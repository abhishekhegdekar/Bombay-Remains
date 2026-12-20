import type { VehicleId } from '../data/vehicles';

/**
 * A body for the player's vehicle that reacts to what the lane-based rules do.
 *
 * The rules (world.ts) still own where the vehicle is for collisions, so spawns stay fair.
 * This adds what you see on top: lane changes that lean and settle with a touch of overshoot,
 * a nose that dips under Brake and lifts under Boost, suspension that kicks over bumps, and a
 * shove and twist when something hits the side. It all runs on damped springs with a fixed step,
 * so it behaves the same at 60 and 30 fps.
 *
 * The visual offset from the rules' position is clamped small (MAX_OFFSET), so what you see
 * never strays from what you can hit.
 */
export interface BodyParams {
  /** Lateral settle: natural frequency (Hz) and damping ratio (below 1 overshoots). */
  latHz: number;
  latZeta: number;
  /** Body roll per m/s² of sideways acceleration (rad), and its spring. */
  roll: number;
  rollHz: number;
  rollZeta: number;
  /** Pitch target under Brake and Boost (rad), and its spring. */
  pitchBrake: number;
  pitchBoost: number;
  pitchHz: number;
  pitchZeta: number;
  /** Suspension heave spring and how hard bumps kick it (m/s). */
  heaveHz: number;
  heaveZeta: number;
  bumpKick: number;
  /** Engine shake at idle and speed (m), e.g. an auto-rickshaw's rattle. */
  rattle: number;
  /** How much a side hit shoves (m/s) and twists (rad/s). Heavier rides move less. */
  shove: number;
  twist: number;
  /**
   * Most the body may roll (rad), springs and all. A car's body only tips a couple of degrees in
   * a lane change; an auto-rickshaw sways more on its soft three wheels; bikes lean into it.
   */
  rollMax: number;
  /** How far the nose turns into a lane change (yaw per unit of sideways over forward speed). */
  yawK: number;
}

const LIGHT: BodyParams = {
  latHz: 2.6, latZeta: 0.62, roll: 0.012, rollHz: 2.4, rollZeta: 0.5,
  pitchBrake: -0.05, pitchBoost: 0.035, pitchHz: 2.2, pitchZeta: 0.55,
  heaveHz: 3.2, heaveZeta: 0.42, bumpKick: 1.4, rattle: 0.03, shove: 2.4, twist: 2.6, rollMax: 0.1, yawK: 1,
};

export const BODY: Record<VehicleId, BodyParams> = {
  // A three-wheeler: light and tippy on soft springs, it sways most of the four-wheel-ish rides
  // (about 6°) and rattles.
  auto: { ...LIGHT, roll: 0.006, rollZeta: 0.6, rattle: 0.035, rollMax: 0.1, yawK: 0.6 },
  // The electric one is the same shape, quieter and a touch steadier.
  eauto: { ...LIGHT, roll: 0.0055, rollZeta: 0.62, rattle: 0.012, rollMax: 0.09, yawK: 0.6 },
  // Two-wheelers lean into turns instead of rolling out of them, and quicker ones lean further.
  scooter: { ...LIGHT, latHz: 3.2, roll: -0.02, rollHz: 3, rollZeta: 0.75, rattle: 0.012, heaveZeta: 0.5, rollMax: 0.16, yawK: 0.55 },
  bike: { ...LIGHT, latHz: 3, roll: -0.022, rollHz: 2.8, rollZeta: 0.75, rattle: 0.014, heaveZeta: 0.5, rollMax: 0.18, yawK: 0.55 },
  sportsbike: { ...LIGHT, latHz: 3.6, roll: -0.026, rollHz: 3.4, rollZeta: 0.78, rattle: 0.008, pitchBoost: 0.05, heaveZeta: 0.55, rollMax: 0.22, yawK: 0.55 },
  // Cars: firm, a couple of degrees of roll, little rattle.
  hatch: { ...LIGHT, latHz: 2.8, roll: 0.0035, rollHz: 2.6, rollZeta: 0.7, rattle: 0.008, bumpKick: 1.15, shove: 1.9, twist: 2, rollMax: 0.04, yawK: 0.5 },
  cab: { ...LIGHT, latHz: 2.8, roll: 0.0038, rollHz: 2.5, rollZeta: 0.7, rattle: 0.01, bumpKick: 1.15, shove: 1.9, twist: 2, rollMax: 0.045, yawK: 0.5 },
  // SUVs and vans sit tall on soft springs: a slower lean, a little more of it, a lazier nose.
  suv: { ...LIGHT, latHz: 2.1, latZeta: 0.58, roll: 0.0045, rollHz: 1.8, rollZeta: 0.62, pitchHz: 1.7, pitchZeta: 0.45, heaveHz: 2.2, heaveZeta: 0.36, bumpKick: 1.1, rattle: 0.006, shove: 1.3, twist: 1.3, rollMax: 0.055, yawK: 0.5 },
  van: { ...LIGHT, latHz: 2.2, latZeta: 0.6, roll: 0.005, rollHz: 1.8, rollZeta: 0.62, pitchHz: 1.8, pitchZeta: 0.45, heaveHz: 2.3, heaveZeta: 0.38, bumpKick: 1.1, rattle: 0.01, shove: 1.4, twist: 1.3, rollMax: 0.06, yawK: 0.5 },
  // The jeep is stiff and bouncy: short springs, lively over bumps, not much lean.
  jeep: { ...LIGHT, latHz: 2.7, latZeta: 0.55, roll: 0.004, rollHz: 2.4, rollZeta: 0.65, heaveHz: 2.8, heaveZeta: 0.34, bumpKick: 1.3, rattle: 0.012, shove: 1.6, twist: 1.7, rollMax: 0.045, yawK: 0.5 },
  // Raj's armoured SUV: heavy, planted, the least lean of the tall rides.
  rig: { ...LIGHT, latHz: 2, latZeta: 0.58, roll: 0.004, rollHz: 1.7, rollZeta: 0.66, pitchHz: 1.6, pitchZeta: 0.45, heaveHz: 2.1, heaveZeta: 0.35, bumpKick: 1.1, rattle: 0.006, shove: 1.1, twist: 1.1, rollMax: 0.05, yawK: 0.45 },
};

/** Largest sideways gap between the drawn body and the rules' position, metres. */
export const MAX_OFFSET = 0.3;
/** Nose-up pitch held through a wheelie (rad). */
export const WHEELIE_PITCH = 0.36;
const STEP = 1 / 120;

/** One damped spring toward a target. */
function spring(pos: number, vel: number, target: number, hz: number, zeta: number, dt: number): [number, number] {
  const w = 2 * Math.PI * hz;
  const acc = -w * w * (pos - target) - 2 * zeta * w * vel;
  vel += acc * dt;
  pos += vel * dt;
  return [pos, vel];
}

export interface BodyInput {
  /** The rules' sideways position, metres. */
  x: number;
  /** -1 braking, 0 cruising, 1 boosting. */
  throttle: number;
  /** Forward speed, m/s. */
  speed: number;
  /** False once the run has ended (the crash animation takes over). */
  alive: boolean;
  /** How rough the road is: 1 a city road, more on broken ghat roads, 0 glass smooth. */
  rough?: number;
}

/**
 * The height of a worn road under one wheel track (m) at distance `d` along it: long gentle
 * swells and shorter ripples, different under the left and right wheels (`side` ±1).
 */
export function roadHeight(d: number, side: number): number {
  return 0.014 * Math.sin(d * 0.37 + side * 0.9) + 0.008 * Math.sin(d * 1.13 + side * 2.1) + 0.004 * Math.sin(d * 3.7 + side * 4.3);
}

export class VehicleBody {
  /** Drawn sideways position, metres (the rules' x plus a small spring offset). */
  x = 0;
  private vx = 0;
  /** Up and down (m), nose pitch, side roll and yaw (rad). */
  heave = 0;
  pitch = 0;
  roll = 0;
  yaw = 0;
  private hv = 0;
  private pv = 0;
  private rv = 0;
  /** Extra yaw from a hit, and its spin. */
  private twist = 0;
  private tv = 0;
  private prevVx = 0;
  private acc = 0;
  private t = 0;
  /** Distance travelled (m), for the road under the wheels. */
  private dist = 0;
  private started = false;
  /** Front wheel up (a two-wheeler's wheelie). */
  wheelie = false;
  p: BodyParams = BODY.auto;

  setVehicle(id: VehicleId): void {
    this.p = BODY[id] ?? BODY.auto;
  }

  /** Puts the body at rest at a position, for a new run. */
  reset(x: number): void {
    this.x = x;
    this.vx = this.prevVx = 0;
    this.heave = this.hv = 0;
    this.pitch = this.pv = 0;
    this.roll = this.rv = 0;
    this.twist = this.tv = 0;
    this.yaw = 0;
    this.acc = 0;
    this.wheelie = false;
    this.started = true;
  }

  /** A pothole, speed breaker or shrugged obstacle under the wheels. `k` scales it (1 normal). */
  bump(k = 1): void {
    this.hv += this.p.bumpKick * k;
    this.pv += 0.35 * k;
    this.rv += (this.t * 7.3) % 1 > 0.5 ? 0.25 * k : -0.25 * k;
  }

  /** A hit from the side: `dir` is +1 when it came from the left (shoves right), -1 from the right. */
  hit(dir: number): void {
    this.vx += this.p.shove * dir;
    this.tv += this.p.twist * dir;
    this.hv += this.p.bumpKick * 0.6;
    this.rv += 0.6 * dir;
  }

  /**
   * Ramming zombies: a thump through the nose. `off` is where it struck across the front (-1 the
   * left corner, +1 the right): a corner hit holds that corner back, so the nose swings towards
   * it and the body rolls and steps a little the other way. Heavier rides (smaller twist and
   * shove) shrug it off more.
   */
  ram(n: number, off = 0): void {
    const k = Math.min(1.5, 0.45 + n * 0.25);
    this.pv -= 0.5 * k;
    this.hv += this.p.bumpKick * 0.35 * k;
    const o = Math.max(-1, Math.min(1, off));
    this.tv -= this.p.twist * 0.5 * o * k;
    this.vx -= this.p.shove * 0.06 * o * k;
    this.rv -= 0.3 * o * k;
  }

  /** Advances the springs by `dt` seconds. */
  update(dt: number, input: BodyInput): void {
    if (!this.started) this.reset(input.x);
    const p = this.p;
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.t += STEP;
      // Sideways: chase the rules' x with a little overshoot, but never stray far from it.
      [this.x, this.vx] = spring(this.x, this.vx, input.x, p.latHz, p.latZeta, STEP);
      const off = this.x - input.x;
      if (Math.abs(off) > MAX_OFFSET) {
        this.x = input.x + Math.sign(off) * MAX_OFFSET;
        if (Math.sign(this.vx) === Math.sign(off)) this.vx *= 0.5;
      }
      // The road itself: the wheels ride its swells, so the body pitches with the slope between the
      // axles and rolls with the difference between the left and right tracks. Stiff, short rides
      // feel more of it; it fades out at a crawl.
      this.dist += Math.max(0, input.speed) * STEP;
      const feel = input.alive ? (input.rough ?? 1) * Math.min(1, input.speed / 8) : 0;
      const wb = 1.6;
      const d = this.dist;
      const roadPitch = feel * ((roadHeight(d + wb, 1) + roadHeight(d + wb, -1)) - (roadHeight(d, 1) + roadHeight(d, -1))) / (2 * wb);
      // (A two-wheeler has one track: it doesn't rock side to side on the road.)
      const roadRoll = p.roll > 0 ? feel * 0.35 * (roadHeight(d + wb / 2, 1) - roadHeight(d + wb / 2, -1)) / 1.4 : 0;
      const latAcc = (this.vx - this.prevVx) / STEP;
      this.prevVx = this.vx;
      // Roll: cars lean out of the turn (the outside drops), bikes lean into it (negative roll).
      // Positive roll drops the left side, so accelerating left (latAcc < 0) drops the right.
      const rollWant = input.alive ? Math.max(-p.rollMax, Math.min(p.rollMax, latAcc * p.roll + roadRoll)) : 0;
      [this.roll, this.rv] = spring(this.roll, this.rv, rollWant, p.rollHz, p.rollZeta, STEP);
      // The springs may overshoot a little (a hit more), never far past what the body can take.
      const rollCap = p.rollMax * 1.6;
      if (Math.abs(this.roll) > rollCap) {
        this.roll = Math.sign(this.roll) * rollCap;
        if (Math.sign(this.rv) === Math.sign(this.roll)) this.rv = 0;
      }
      // Pitch: nose down under Brake, up under Boost.
      const pitchWant = roadPitch + (!input.alive ? 0 : this.wheelie ? WHEELIE_PITCH : input.throttle < 0 ? p.pitchBrake : input.throttle > 0 ? p.pitchBoost : 0);
      [this.pitch, this.pv] = spring(this.pitch, this.pv, pitchWant, p.pitchHz, p.pitchZeta, STEP);
      // Heave: the suspension settles back to rest after a kick.
      [this.heave, this.hv] = spring(this.heave, this.hv, 0, p.heaveHz, p.heaveZeta, STEP);
      // A hit's twist springs back straight.
      [this.twist, this.tv] = spring(this.twist, this.tv, 0, 1.6, 0.5, STEP);
    }
    // Heading follows sideways speed against forward speed, plus any twist from a hit.
    const fwd = Math.max(6, input.speed);
    this.yaw = input.alive ? -Math.atan2(this.vx, fwd) * 1.6 * p.yawK + this.twist : 0;
    this.heave = Math.max(-0.08, Math.min(0.25, this.heave));
    this.pitch = Math.max(-0.14, Math.min(this.wheelie ? WHEELIE_PITCH + 0.06 : 0.14, this.pitch));
  }

  /** Engine rattle to add to the heave this frame, metres. */
  rattle(time: number, speed: number, running: boolean): number {
    if (!running) return 0;
    const k = this.p.rattle * (0.6 + Math.min(1, speed / 25) * 0.4);
    return (Math.sin(time * 41) * 0.6 + Math.sin(time * 67 + 1.3) * 0.4) * 0.5 * k + k * 0.5;
  }
}

/**
 * A simple gearbox, so the engine note climbs through each gear and drops on a shift instead of
 * rising in one long whine. Two-wheelers and autos rev higher.
 */
export class Gearbox {
  gear = 1;
  /** 0..1 engine speed within the rev range. */
  rpm = 0.2;
  /** Seconds left of a gear change (the note dips while the clutch is in). */
  shiftT = 0;
  constructor(private readonly tops: number[] = [7, 13, 19, 26, 34]) {}

  update(dt: number, speed: number, throttle: number): void {
    const tops = this.tops;
    let g = 1;
    while (g < tops.length && speed > tops[g - 1]! - (g < this.gear ? 1.2 : 0)) g++;
    if (g !== this.gear) {
      this.gear = g;
      this.shiftT = 0.18;
    }
    const lo = g === 1 ? 0 : tops[g - 2]! * 0.55;
    const hi = tops[g - 1]!;
    let want = 0.18 + 0.82 * Math.max(0, Math.min(1, (speed - lo) / Math.max(1, hi - lo)));
    if (throttle > 0) want = Math.min(1, want + 0.08);
    if (this.shiftT > 0) {
      this.shiftT -= dt;
      want *= 0.75;
    }
    this.rpm += (want - this.rpm) * Math.min(1, dt * 10);
  }
}
