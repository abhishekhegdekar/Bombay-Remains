/**
 * The street under Raj's window in the opening: the infected walking down it, and the patrol car that
 * comes tearing up the other lane. Where each of them is at any moment is worked out here, away from
 * the picture, so that a test can hold the car clear of every one of them from first frame to last.
 */
import type { ZombieKind } from './zombieRig';

export interface StreetWalker {
  kind: ZombieKind;
  /** Which of the city's people they were (rig.ts zombieLook). */
  look: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** When they come into it, seconds. */
  delay: number;
}

/** The car: when it turns into the street, where, how fast, and half its width and length. */
export const PATROL = { from: 8.5, z: -160, x: 2.4, speed: 26, halfW: 0.95, halfL: 2.2, gone: 60 } as const;

/** Parked across the near lane at the end of the street: x, z, lamp, which way it stands. */
export const PARKED_POLICE: ReadonlyArray<readonly [x: number, z: number, lamp: string, dir: 1 | -1]> = [
  [-2.1, -95, '#ff3a2a', 1],
  [-2.4, -101.5, '#3a6aff', -1],
];

/** The first is the one the camera comes down behind. Small screens draw only the first four. */
export const STREET_WALKERS: readonly StreetWalker[] = [
  { kind: 'walker', look: 1, x: -1, z: -10, vx: 0.05, vz: -1.15, delay: 0 },
  { kind: 'runner', look: 3, x: 0.1, z: -66, vx: 0, vz: 0.9, delay: 6 },
  { kind: 'walker', look: 6, x: 0.3, z: -14.5, vx: -0.02, vz: -0.95, delay: 0 },
  { kind: 'walker', look: 9, x: -3.4, z: -19, vx: 0.1, vz: -0.9, delay: 0 },
  { kind: 'brute', look: 2, x: -0.9, z: -25, vx: -0.02, vz: -0.8, delay: 0 },
  { kind: 'walker', look: 12, x: 0.35, z: -30, vx: -0.02, vz: -0.9, delay: 0 },
  { kind: 'walker', look: 14, x: -2.6, z: -32, vx: 0.05, vz: -0.85, delay: 0 },
];

/** The patrol car at `t` seconds, or null while it is not in the street. */
export function patrolAt(t: number): { x: number; z: number } | null {
  const z = PATROL.z + (t - PATROL.from) * PATROL.speed;
  return t < PATROL.from || z > PATROL.gone ? null : { x: PATROL.x, z };
}

/** How long one of them takes to come round, and how fast each kind goes after the car. */
const TURN = 1.2;
const AFTER: Partial<Record<ZombieKind, number>> = { runner: 4.4, brute: 1.1 };

export interface WalkerNow { x: number; z: number; /** Radians: 0 faces +z. */ face: number; /** Metres a second. */ speed: number }

/**
 * One of them at `t`: shuffling along, until the car has gone by; then it comes round, one a moment
 * after another, and goes after the noise.
 */
export function walkerAt(i: number, t: number): WalkerNow {
  const w = STREET_WALKERS[i]!;
  const h0 = Math.atan2(w.vx, w.vz);
  const s = Math.max(0, t - w.delay);
  // When the car draws level with them, and how long it takes to sink in.
  const near = w.z + w.vz * Math.max(0, PATROL.from + (w.z - PATROL.z) / PATROL.speed - w.delay);
  const heard = PATROL.from + (near - PATROL.z) / PATROL.speed + 0.15 + ((i * 7) % 5) * 0.09;
  if (t <= heard) return { x: w.x + w.vx * s, z: w.z + w.vz * s, face: h0, speed: t < w.delay ? 0 : Math.hypot(w.vx, w.vz) };
  const s0 = heard - w.delay;
  const [x0, z0] = [w.x + w.vx * s0, w.z + w.vz * s0];
  const go = AFTER[w.kind] ?? 1.5;
  const u = t - heard;
  const k = Math.min(1, u / TURN);
  // The old way dies out as the new one comes in.
  const gone = u < TURN ? (u * u) / (2 * TURN) : TURN / 2 + (u - TURN);
  const left = u < TURN ? u - (u * u) / (2 * TURN) : TURN / 2;
  const e = k * k * (3 - 2 * k);
  // To face the way it went (+z), all of them round by the side it went past on.
  const d = h0 < 0 ? -h0 : (Math.PI * 2 - h0) % (Math.PI * 2);
  return { x: x0 + w.vx * left, z: z0 + w.vz * left + go * gone, face: h0 + d * e, speed: Math.hypot(w.vx, w.vz) * (1 - k) + go * k };
}
