import * as THREE from 'three';
import type { Dressed } from './dress';
import type { FaceData } from './human';
import type { KitJoint } from './kit';

/**
 * Dressed bodies, kept once made. Cutting a person's clothes and binding them to the skeleton is the
 * slowest part of opening a place (30 to 50 ms each on a desktop, several times that on a phone), and
 * the same people turn up in scene after scene. A second Raj, or a zombie seen before, reuses the
 * finished arrays; only a new mesh and its GPU buffers are made.
 */
export interface FinishedBody {
  dressed: Omit<Dressed, 'geometry'>;
  body: THREE.BufferGeometry;
  /** The joint groups that are the skeleton's bones, by name and in order. */
  bones: string[];
  bounds: THREE.Box3[];
  face: FaceData;
  faceScale: THREE.Vector3;
  /** Glowing kit (the eyes of the infected), drawn on its own, in its joint's frame. */
  glow: Array<{ joint: KitJoint; geo: THREE.BufferGeometry }>;
}

/** Newest last. The oldest is dropped past `limit`: about 0.7 MB each. */
const kept = new Map<string, FinishedBody>();
let limit = 40;

/** How many bodies to keep: fewer on phones with little memory. */
export function keepBodies(n: number): void {
  limit = n;
  trim();
}

/** Memory is short: lets half of them go, and keeps to that from now on. */
export function keepFewerBodies(): void {
  keepBodies(Math.max(6, Math.floor(limit / 2)));
}

function trim(): void {
  for (const k of kept.keys()) {
    if (kept.size <= limit) return;
    kept.delete(k);
  }
}

export function finishedBody(key: string): FinishedBody | undefined {
  const b = kept.get(key);
  if (b) {
    kept.delete(key);
    kept.set(key, b);
  }
  return b;
}

export function keepBody(key: string, b: FinishedBody): void {
  kept.set(key, b);
  trim();
}

/** Whether another one can be kept without letting an older one go. */
export const roomForBodies = (): boolean => kept.size < limit;

/** For tests: how many bodies are held. */
export const bodiesKept = (): number => kept.size;

/**
 * A geometry of its own over the same arrays. Each has its own GPU buffers, so either can be disposed
 * without touching the other. The arrays must not be written to.
 */
export function shareGeometry(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const twin = (a: THREE.BufferAttribute): THREE.BufferAttribute => {
    const t = new THREE.BufferAttribute(a.array, a.itemSize, a.normalized);
    t.gpuType = a.gpuType;
    return t;
  };
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, twin(a as THREE.BufferAttribute));
  if (g.index) out.setIndex(twin(g.index));
  if (g.boundingSphere) out.boundingSphere = g.boundingSphere.clone();
  if (g.boundingBox) out.boundingBox = g.boundingBox.clone();
  return out;
}
