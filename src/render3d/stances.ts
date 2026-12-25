import * as THREE from 'three';
import type { HandPlace } from './limbs';

/**
 * How people hold their arms when they are not busy: hands clasped in front, arms folded, hands on
 * the hips (or one of them), thumbs in the belt, a hand at the chin or on the strap of a bag. Each hand is placed on the person's own body (its real front and sides, clothes
 * included), so it lies on them and never through them, whatever their size or build.
 */
export type Stance = 'none' | 'clasp' | 'fold' | 'hips' | 'hip' | 'belt' | 'chin' | 'strap';

/** A person's own trunk, in the torso's space: how far forward it comes, and half its width. */
export interface Trunk {
  front(x: number, y: number): number;
  back(x: number, y: number): number;
  half(y: number): number;
}
/** For figures with no measured body (the plain crowd). */
export const PLAIN_TRUNK: Trunk = { front: (x) => 0.15 - Math.abs(x) * 0.25, back: (x) => -0.13 + Math.abs(x) * 0.25, half: () => 0.19 };

/** Both hands of a stance, left (at -x) then right, and how far their fingers close: thumb, index, rest. */
export interface Hands {
  /** null: that arm hangs. */
  L: HandPlace | null;
  R: HandPlace | null;
  curlL: [number, number, number];
  curlR: [number, number, number];
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** The front-most of the body over a strip, so a forearm laid across it clears it all along. */
function clear(t: Trunk, x0: number, x1: number, y: number, r: number): number {
  let z = 0;
  for (let i = 0; i <= 6; i++) for (const dy of [-r, 0, r]) z = Math.max(z, t.front(x0 + ((x1 - x0) * i) / 6, y + dy));
  return z;
}

export function handsFor(kind: Exclude<Stance, 'none'>, t: Trunk): Hands {
  switch (kind) {
    case 'clasp': {
      // Low in front, one hand laid over the back of the other.
      const y = -0.1;
      const z = clear(t, -0.08, 0.08, y, 0.05);
      return {
        L: { at: V(-0.004, y - 0.012, z + 0.04), fingers: V(0.8, -0.62, 0.05), palm: V(0.05, 0.05, -1), pole: V(-0.8, -0.5, -0.75) },
        R: { at: V(0.006, y + 0.012, z + 0.078), fingers: V(-0.8, -0.6, 0), palm: V(-0.1, 0, -1), pole: V(0.8, -0.5, -0.75) },
        curlL: [0.25, 0.3, 0.38],
        curlR: [0.3, 0.42, 0.5],
      };
    }
    case 'fold': {
      // Forearms across the ribs, the left one under, each hand on the other arm.
      const y = 0.145;
      const z = clear(t, -0.13, 0.13, y, 0.05);
      const w = t.half(y);
      return {
        L: { at: V(w - 0.045, y + 0.03, z + 0.02), fingers: V(1, 0.32, -0.45), palm: V(-0.35, 0.05, -1), pole: V(-0.75, -1, 0.1) },
        R: { at: V(-w + 0.03, y + 0.065, z + 0.075), fingers: V(-1, 0.25, -0.5), palm: V(0.4, -0.1, -1), pole: V(0.75, -1, 0.1) },
        curlL: [0.2, 0.3, 0.35],
        curlR: [0.2, 0.35, 0.4],
      };
    }
    case 'hips':
    case 'hip': {
      const y = -0.035;
      const w = t.half(y);
      const one = (s: number): HandPlace => ({ at: V(s * (w + 0.022), y, 0.035), fingers: V(-s * 0.3, -0.42, 0.85), palm: V(-s, 0, -0.1), pole: V(s, 0.15, -0.7) });
      return { L: kind === 'hip' ? null : one(-1), R: one(1), curlL: [0.3, 0.32, 0.4], curlR: [0.3, 0.32, 0.4] };
    }
    case 'belt': {
      // Thumbs hooked at the front of the waist.
      const y = -0.03;
      const one = (s: number): HandPlace => ({ at: V(s * 0.115, y, clear(t, s * 0.06, s * 0.15, y, 0.04) + 0.035), fingers: V(-s * 0.35, -1, 0.1), palm: V(s * 0.1, 0, -1), pole: V(s, -0.25, -0.6) });
      return { L: one(-1), R: one(1), curlL: [0.1, 0.4, 0.5], curlR: [0.1, 0.4, 0.5] };
    }
    case 'chin': {
      // Thinking: one arm across, the other elbow on it and the fingers at the chin.
      const y = 0.15;
      const z = clear(t, -0.1, 0.13, y, 0.05);
      return {
        L: { at: V(0.115, y, z + 0.045), fingers: V(1, 0.12, -0.2), palm: V(0, 0.35, -1), pole: V(-0.75, -1, 0.1) },
        R: { at: V(0.022, 0.482, Math.max(0.2, t.front(0.04, 0.4) + 0.08)), fingers: V(-0.42, 0.9, -0.28), palm: V(-0.35, -0.1, -1), pole: V(0.5, -1, 0.25) },
        curlL: [0.2, 0.3, 0.35],
        curlR: [0.15, 0.3, 0.62],
      };
    }
    case 'strap': {
      // A hand up on the strap of a bag, or on the collar.
      const y = 0.31;
      return {
        L: null,
        R: { at: V(0.105, y, clear(t, 0.05, 0.14, y, 0.04) + 0.045), fingers: V(-0.6, 0.8, -0.05), palm: V(-0.1, 0, -1), pole: V(0.7, -1, -0.15) },
        curlL: [0.25, 0.3, 0.38],
        curlR: [0.4, 0.7, 0.8],
      };
    }
  }
}

/** A radio at the ear: up by the mouth in the fist, the elbow down. */
export const RADIO: HandPlace = { at: V(0.105, 0.545, 0.225), fingers: V(-0.28, 0.6, 0.72), palm: V(-0.9, 0.1, -0.42), pole: V(0.55, -1, -0.25) };
/** Pointing: the arm out in front and a little to the side, the first finger straight. */
export const POINT: HandPlace = { at: V(0.29, 0.44, 0.55), fingers: V(0.12, 0.06, 1), palm: V(-0.45, -1, 0), pole: V(0.6, -1, 0) };
/** Hands thrown up in front of the chest, palms out. `s` is the side: -1 left, 1 right. */
export const guardHand = (s: number): HandPlace => ({ at: V(s * 0.17, 0.36, 0.33), fingers: V(-s * 0.12, 1, 0.2), palm: V(-s * 0.15, -0.15, 1), pole: V(s * 0.8, -1, 0) });
/** Waving, `swing` -1..1. */
export const waveHand = (swing: number): HandPlace => ({ at: V(0.36 + swing * 0.07, 0.72, 0.16), fingers: V(swing * 0.4, 1, 0.1), palm: V(-0.1, -0.05, 1), pole: V(0.7, -1, -0.1) });

/** Both hands out in a shove, palms first. */
export const shoveHand = (s: number): HandPlace => ({ at: V(s * 0.14, 0.35, 0.5), fingers: V(-s * 0.1, 1, 0.35), palm: V(0, -0.2, 1), pole: V(s * 0.9, -0.8, 0) });
/** An arm held out low across whoever is behind, the palm turned back to them. */
export const shieldHand = (s: number): HandPlace => ({ at: V(s * 0.46, 0.08, 0.2), fingers: V(s * 1, -0.75, 0.25), palm: V(s * 0.2, -0.1, -1), pole: V(s * 0.4, -0.5, -0.9) });
/** Hands drawn up under the chin, frightened. */
export const huddleHand = (s: number, t: Trunk): HandPlace => ({ at: V(s * 0.045, 0.37 + s * 0.012, Math.max(t.front(s * 0.04, 0.37), t.front(s * 0.04, 0.28)) + 0.07), fingers: V(-s * 0.45, 1, 0.1), palm: V(-s * 0.35, 0, -1), pole: V(s * 0.7, -1, -0.1) });
/** Pointing `a` radians to the side (towards +x), with the arm on that side. */
export const pointHand = (a: number): HandPlace => {
  const s = a < 0 ? -1 : 1;
  const x = Math.sin(a);
  const z = Math.cos(a);
  return { at: V(s * 0.18 + x * 0.52, 0.42, 0.05 + z * 0.52), fingers: V(x, 0.05, z), palm: V(-s * 0.3 * z, -1, s * 0.3 * x), pole: V(s * 0.6, -1, -0.2) };
};

/** A wrench swung overarm in the right hand, `u` 0 (drawn back) to 1 (through): both hands, and how far the shoulders turn with it. */
export function wrenchSwing(u: number): { right: HandPlace; left: HandPlace; twist: number } {
  const keys: Array<[number, number[], number[]]> = [
    [0, [0.26, 0.42, 0.26], [0, 0.6, 0.8]],
    [0.24, [0.3, 0.7, -0.06], [0, 1, -0.1]],
    [0.42, [0.06, 0.4, 0.5], [-0.25, -0.35, 1]],
    [0.62, [-0.14, 0.06, 0.38], [-0.4, -1, 0.3]],
    [1, [0.18, 0.14, 0.32], [-0.1, 0.2, 1]],
  ];
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1]![0]) i++;
  const [a, b] = [keys[i]!, keys[i + 1]!];
  const k = THREE.MathUtils.smoothstep(u, a[0], b[0]);
  const mix = (p: number[], q: number[]): THREE.Vector3 => V(...(p.map((v, j) => v + (q[j]! - v) * k) as [number, number, number]));
  const twist = -0.35 * Math.min(1, u / 0.24) + 0.8 * THREE.MathUtils.smoothstep(u, 0.24, 0.55) - 0.45 * THREE.MathUtils.smoothstep(u, 0.65, 1);
  return {
    right: { at: mix(a[1], b[1]), fingers: mix(a[2], b[2]), palm: V(-1, 0, 0), pole: V(0.9, -0.5, -0.3) },
    left: { ...guardHand(-1), at: V(-0.24, 0.2 + 0.12 * (1 - u), 0.28) },
    twist: -twist,
  };
}
