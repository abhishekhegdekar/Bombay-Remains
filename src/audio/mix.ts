/**
 * Pure rules for the mix: which theme plays, which surface Raj walks on, how much echo a place
 * has, and how the sound muffles when he is hurt. Kept free of Web Audio so it can be tested.
 */
import type { FootLayout } from '../systems/foot';
import type { RunTheme } from './music';

export type Surface = 'tile' | 'concrete' | 'gravel' | 'water';
export type Room = 'none' | 'room' | 'stair' | 'hall';

const SURFACE: Record<FootLayout, Surface> = {
  flat: 'tile', apartment: 'tile', stairwell: 'concrete', mall: 'tile', pump: 'concrete', gates: 'gravel', roadblock: 'gravel', camp: 'gravel', temple: 'concrete', falls: 'gravel', shore: 'gravel', tunnel: 'concrete', house: 'tile', ward: 'tile', dam: 'concrete',
};
const ROOM: Record<FootLayout, Room> = {
  flat: 'room', apartment: 'room', stairwell: 'stair', mall: 'hall', pump: 'none', gates: 'none', roadblock: 'none', camp: 'none', temple: 'none', falls: 'none', shore: 'none', tunnel: 'stair', house: 'room', ward: 'hall', dam: 'none',
};

export const surfaceFor = (layout: FootLayout): Surface => SURFACE[layout];
export const roomFor = (layout: FootLayout): Room => ROOM[layout];

/** Seconds between footsteps while Raj walks. */
export const STEP_EVERY = 0.36;

export interface ThemeCtx {
  mode: 'free' | 'story' | 'foot';
  /** The road's own theme. */
  base: RunTheme;
  night: boolean;
  /** The ending scene and credits. */
  ending: boolean;
  /** A cut scene, people talking, or a camp's notice board. */
  talking?: boolean;
  /** On foot inside a camp. */
  camp?: boolean;
}

/** The theme for the moment: the map's theme in Free Run, a night variant on dark Story drives, something sparse on foot, and quiet music for camps and scenes. */
export function themeFor(c: ThemeCtx): RunTheme {
  if (c.ending) return 'ending';
  if (c.talking) return 'scene';
  if (c.camp) return 'camp';
  if (c.mode === 'foot') return 'stealth';
  if (c.mode === 'story' && c.night && c.base === 'zombie') return 'night';
  return c.base;
}

/** 0 while Raj has more than 40% of his health, rising to 1 as he nears zero. */
export function hurtLevel(hp: number, max: number): number {
  const k = max > 0 ? hp / max : 1;
  return k >= 0.4 ? 0 : Math.min(1, (0.4 - Math.max(0, k)) / 0.4);
}

/**
 * Where a zombie's groan sits: pan -1 (left) .. 1 (right) from its side offset, and how near it
 * is, 0 (far) .. 1 (right there). Returns null when it is too far to hear.
 */
export function groanAt(dx: number, dz: number, range: number): { pan: number; near: number } | null {
  const d = Math.hypot(dx, dz);
  if (d > range) return null;
  return { pan: Math.max(-1, Math.min(1, dx / 4)), near: 1 - d / range };
}

/** A tyre squeal: a lane change at speed, with the SUV turning hard. */
export const squeals = (speed: number, maxSpeed: number): boolean => maxSpeed > 0 && speed / maxSpeed > 0.75;

/**
 * Engine revs for the sound, 0..1, from the gearbox (`rpm`, 0..1 within the gear), the share of
 * top speed and any boost above normal throttle. Mostly road speed with the gears on top: driven
 * by the gearbox alone, every gear was a full sweep from idle to the red line, a siren-like rise
 * over and over while accelerating.
 */
export function driveRevs(rpm: number, speedK: number, boost: number): number {
  const r = 0.2 + 0.45 * Math.max(0, Math.min(1, speedK)) + 0.3 * Math.max(0, Math.min(1, rpm)) + 0.15 * Math.max(0, boost);
  return Math.min(1, r);
}
