import type { Verge } from './footway';
import type * as THREE from 'three';
import { ObstacleKind } from '../data/obstacles';
import type { GraphicsQuality } from '../storage/save';
import type { crowdHitMaterials } from './crowd';

/** Sizes, limits and small rules that the road view's files share. */

export const BLOCK_VARIANTS = 6;
export const CHUNK_POOL = 8;
/** Metres from which a street block shows rough copies of what is parked along it. */
export const ROUGH_FROM: Record<GraphicsQuality, number> = { low: 18, medium: 22, high: 28 };
/** Seconds a rammed zombie spends in the air. */
export const ZOMBIE_AIR = 0.46;
/** Obstacles that get knocked aside when hit. */
export const KNOCKABLE: ReadonlySet<number> = new Set([ObstacleKind.Handcart, ObstacleKind.Barricade, ObstacleKind.Roadworks]);
export const PARTICLES = 90;
export const RAIN_MAX = 700;
export const SNOW_MAX = 520;
export const POPUPS = 8;
/** The 3D camera sees further up the road than the 2D view, so rows are spawned further ahead. */
export const VIEW_AHEAD = 46;

export const DUST = 0;
export const DEBRIS = 1;
export const EXHAUST = 2;
export const SMOKE = 3;
export const PARTICLE_COLOURS = ['#c8b08a', '#3a332c', '#e2e2e6', '#3b3b40'];

/** Picks a block design for chunk k (deterministic, so a block looks the same when you pass it again). */
export function blockVariant(k: number): number {
  return (Math.imul(k + 7, 2654435761) >>> 0) % BLOCK_VARIANTS;
}
export function roadVariant(k: number): number {
  const h = (Math.imul(k + 3, 40503) >>> 0) % 7;
  return h === 0 ? 3 : h % 3;
}

export interface Chunk {
  k: number;
  block: THREE.Mesh;
  glow: THREE.Mesh;
  pools: THREE.Mesh;
  fires: number[];
  verge: Verge;
  signs: THREE.Mesh;
  road: THREE.Mesh;
  water: THREE.Mesh;
  crowd: THREE.Mesh;
}

/** One slot of the world's obstacle pool. */
export interface ObstacleMesh {
  group: THREE.Group;
  prop: THREE.Mesh;
  /** A knocked-down zombie's own crowd materials (made the first time one in this slot goes down). */
  hit?: ReturnType<typeof crowdHitMaterials>;
}

/** Which block of a real place block k is (0 the first), counting from its nearest repeat; outside it, below 0 or past its length. */
export function into(sg: { k0: number; every: number }, k: number, before = 0): number {
  const d = k - sg.k0;
  if (!sg.every || d < -before) return d;
  return ((((d + before) % sg.every) + sg.every) % sg.every) - before;
}
