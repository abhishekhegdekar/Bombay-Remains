/**
 * The holds of blocking.ts that are not for a bed, struck over the pose a figure already has:
 * sitting on a can or a step, a palm on the road, arms in the air, a shoulder to a boat, a lamp
 * held up. `t` is the scene's clock and `line` how long the line has run.
 */
import * as THREE from 'three';
import type { Held } from './company';
import type { Hold } from './blocking';
import { sink } from './sneak';
import type { Figure } from './rig';
import { RADIO, waveHand } from './stances';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** How high the hips are over the soles, standing. */
const hipHeight = (f: Figure): number => (f.hips.position.y + f.legL.position.y) * f.root.scale.y;

/** Sits a figure down on something `seat` high at its root's x and z; its feet find the ground at `floor`. */
function sit(f: Figure, seat: number, floor: number, seed: number): void {
  const s = f.root.scale.y;
  const stand = hipHeight(f);
  // The hip joint of somebody sitting is a hand's breadth over the seat.
  const hip = seat + 0.1 * s;
  f.root.position.y = hip - stand;
  const thigh = f.shinL.position.length() * s;
  const shin = f.footL.position.length() * s + 0.07 * s;
  const lift = Math.max(-0.5, Math.min(0.6, (floor + shin - hip) / thigh));
  const up = Math.asin(lift);
  const wide = f.look.sex === 'f' || f.look.extras?.includes('seated') ? 0.02 : 0.13;
  for (const [leg, low, side] of [[f.legL, f.shinL, -1], [f.legR, f.shinR, 1]] as const) {
    // One foot a little further out than the other, and never both the same.
    const out = 0.1 * Math.sin(seed * 5 + side);
    leg.rotation.set(-(Math.PI / 2 + up), 0, side * wide);
    // Short legs that do not reach the ground hang and swing.
    const hang = lift <= -0.499;
    low.rotation.x = Math.PI / 2 + up - 0.12 + out + (hang ? Math.sin(seed * 7 + side) * 0.12 : 0);
  }
}

/** Both hands loose on the knees. */
function onKnees(f: Figure, side: 'L' | 'R', seed: number): void {
  const s = side === 'R' ? 1 : -1;
  const y = f.legL.position.y - f.torso.position.y;
  f.hand(side, { at: V(s * (0.13 + 0.02 * Math.sin(seed * 3)), y + 0.13, 0.33), fingers: V(-s * 0.2, -0.35, 1), palm: V(-s * 0.1, -1, -0.3), pole: V(s, -0.2, -0.4) }, 1, [0.12, 0.22, 0.28]);
}

export function strike(f: Figure, hold: Hold, seat: number, floor: number, has: Held | undefined, gun: THREE.Object3D | null, t: number, line: number, seed: number): void {
  const e = Math.min(1, line * 2.2);
  switch (hold) {
    case 'sit': {
      sit(f, seat, floor, seed);
      const lean = 0.16 + 0.05 * Math.sin(seed * 4.7);
      f.torso.rotation.x = lean + Math.sin(t * 1.1 + seed) * 0.01;
      f.head.rotation.x -= lean * 0.6;
      onKnees(f, 'L', seed);
      if (has === 'shotgun' && gun) {
        // Across both knees, a hand on the stock and one on the barrels.
        const y = f.legL.position.y - f.torso.position.y + 0.135;
        gun.position.set(0.03, y, 0.27);
        gun.rotation.set(0, Math.PI + 0.1, 0.04);
        f.hand('R', { at: V(0.17, y + 0.045, 0.27), fingers: V(-0.7, -0.2, 0.7), palm: V(-0.1, -1, 0.1), pole: V(1, -0.3, -0.5) }, 1, [0.35, 0.45, 0.6]);
        f.hand('L', { at: V(-0.19, y + 0.05, 0.3), fingers: V(0.6, -0.2, 0.75), palm: V(0.1, -1, 0.1), pole: V(-1, -0.3, -0.5) }, 1, [0.35, 0.5, 0.6]);
      } else if (has === 'wireless') {
        f.hand('R', RADIO, 1, [0.75, 0.7, 0.78]);
        f.head.rotation.z -= 0.1;
      } else if (has === 'biscuit') {
        const bite = Math.max(0, Math.sin(t * 0.55 + seed)) ** 6;
        f.hand('R', { at: V(0.09 - bite * 0.05, 0.22 + bite * 0.25, 0.34 - bite * 0.1), fingers: V(-0.5, 0.8, 0.3), palm: V(-0.3, 0.1, -1), pole: V(0.7, -1, 0) }, 1, [0.7, 0.7, 0.75]);
      } else if (has) {
        // Upright from the fist on his thigh, or let down between his knees.
        const up = Math.sin(seed * 9) > -0.2;
        const y = f.legL.position.y - f.torso.position.y + 0.17;
        f.hand('R', { at: V(0.16, y, 0.32), fingers: V(-0.15, up ? -0.1 : -0.9, 1), palm: V(-1, 0, -0.1), pole: V(1, -0.4, -0.4) }, 1, [0.8, 0.9, 0.95]);
      } else onKnees(f, 'R', seed);
      return;
    }
    case 'palm': {
      // Down on the right knee, and his hand flat on the tar beside it.
      const s = f.root.scale.y;
      const drop = f.shinR.position.length() * 0.97;
      f.hips.position.y -= drop * e;
      f.legL.rotation.set(-1.5 * e, 0, -0.08 * e);
      f.shinL.rotation.x = 1.5 * e;
      f.legR.rotation.set(0.1 * e, 0, 0.06 * e);
      f.shinR.rotation.x = 1.5 * e;
      f.torso.rotation.set(0.82 * e, -0.1 * e, 0.08 * e);
      f.head.rotation.x += 0.12 * e;
      f.root.updateMatrixWorld(true);
      const on = f.root.localToWorld(V(0.27, 0.025 / s, 0.46));
      const way = (x: number, y: number, z: number): THREE.Vector3 => V(x, y, z).applyQuaternion(f.root.quaternion);
      f.handOn('R', { at: on, fingers: way(-0.1, 0, 1), palm: V(0, -1, 0), pole: way(1, 0.3, -0.6) }, e, [0.05, 0, 0]);
      f.hand('L', { at: V(-0.12, -0.08, 0.34), fingers: V(0.3, -0.4, 1), palm: V(0, -1, -0.3), pole: V(-1, -0.2, -0.2) }, e, [0.2, 0.3, 0.35]);
      return;
    }
    case 'cheer': {
      const s = Math.sin(t * 6.2 + seed * 3);
      const r = waveHand(s);
      const l = waveHand(-Math.sin(t * 5.7 + seed * 5));
      f.hand('R', { ...r, at: r.at.clone().setY(0.78 + 0.03 * s) }, e, [0.1, 0.06, 0.1]);
      f.hand('L', { at: l.at.clone().setX(-l.at.x).setY(0.77), fingers: l.fingers.clone().setX(-l.fingers.x), palm: V(0.1, -0.05, 1), pole: V(-0.7, -1, -0.1) }, e, [0.1, 0.06, 0.1]);
      f.head.rotation.x -= 0.1;
      return;
    }
    case 'hop': {
      // Three small jumps, both feet together, and a rest to think about it.
      const u = (t * 0.8 + seed) % 2;
      const beat = u < 1.2 ? (u % 0.4) / 0.4 : 0;
      const up = Math.max(0, Math.sin(Math.PI * Math.min(1, beat / 0.8)));
      const bend = u < 1.2 ? 1 - up : 0.15;
      f.root.position.y += 0.19 * up;
      sink(f, 0.09 * bend);
      for (const [side, s] of [['L', -1], ['R', 1]] as const) f.hand(side, { at: V(s * (0.26 + 0.12 * up), 0.12 + 0.3 * up, 0.14), fingers: V(s * 0.3, -0.7 + up, 0.5), palm: V(-s, 0, 0), pole: V(s, -0.2, -0.6) }, e, [0.4, 0.45, 0.5]);
      return;
    }
    case 'wave':
      f.hand('R', waveHand(Math.sin(t * 7 + seed)), e, [0.1, 0.06, 0.1]);
      return;
    case 'push': {
      // One leg driven back, both palms on the wood; it gives a hand's breadth at each heave.
      const heave = Math.max(0, Math.sin(t * 1.9)) ** 2;
      f.hips.position.y -= 0.1;
      f.legL.rotation.x = -0.75 - 0.06 * heave;
      f.shinL.rotation.x = 0.95 - 0.1 * heave;
      f.legR.rotation.x = 0.42 + 0.1 * heave;
      f.shinR.rotation.x = 0.28 - 0.12 * heave;
      f.torso.rotation.set(0.62 + 0.09 * heave, 0, 0);
      f.head.rotation.x -= 0.32;
      for (const [side, s] of [['L', -1], ['R', 1]] as const) f.hand(side, { at: V(s * 0.17, 0.3, 0.5), fingers: V(-s * 0.15, 0.75, 0.6), palm: V(0, -0.45, 1), pole: V(s, -0.9, 0) }, 1, [0.1, 0.05, 0.05]);
      return;
    }
    case 'lamp':
      f.hand('R', { at: V(0.27, 0.62 + 0.012 * Math.sin(t * 2.1), 0.4), fingers: V(-0.35, 0.45, 1), palm: V(-1, 0, 0.1), pole: V(0.8, -1, 0) }, e, [0.8, 0.9, 0.95]);
      return;
    case 'count': {
      // One finger, going along a row of something.
      const k = (Math.sin(t * 2.4) + 1) / 2;
      f.hand('R', { at: V(0.17 - k * 0.14, 0.2 + 0.015 * Math.sin(t * 9.6), 0.42), fingers: V(-0.25, -0.35, 1), palm: V(-0.4, -1, 0), pole: V(0.9, -0.7, -0.1) }, e, [0.55, 0.02, 0.92]);
      f.head.rotation.x += 0.12 * e;
      return;
    }
    case 'cough': {
      // Two or three together, a hand up to the mouth, then a breath.
      const u = (t * 0.55) % 1;
      const jolt = u < 0.62 ? Math.max(0, Math.sin((u / 0.62) * Math.PI * 6)) ** 2 * (1 - u) : 0;
      f.torso.rotation.x += (0.16 + 0.13 * jolt) * e;
      f.head.rotation.x += (0.18 + 0.12 * jolt) * e;
      f.hand('R', { at: V(0.05, 0.43 - 0.02 * jolt, 0.2), fingers: V(-0.9, 0.35, 0.1), palm: V(0, 0.1, -1), pole: V(0.7, -1, 0.1) }, e, [0.75, 0.85, 0.9]);
      f.hand('L', { at: V(-0.06, 0.16, 0.2), fingers: V(0.9, 0.3, 0.1), palm: V(0, 0, -1), pole: V(-0.8, -0.8, 0) }, e, [0.3, 0.35, 0.4]);
      return;
    }
    case 'ring': {
      // One hand up on the rope, and a pull that goes down through the knees.
      const pull = Math.max(0, Math.sin(t * 2.6)) ** 2;
      f.hips.position.y -= 0.035 * pull;
      f.legL.rotation.x -= 0.2 * pull;
      f.shinL.rotation.x += 0.34 * pull;
      f.legR.rotation.x -= 0.2 * pull;
      f.shinR.rotation.x += 0.34 * pull;
      f.hand('R', { at: V(0.03, 0.55 - 0.17 * pull, 0.3), fingers: V(-0.5, 0.75, 0.5), palm: V(-0.9, -0.3, 0.2), pole: V(0.9, -0.9, 0) }, e, [0.8, 0.9, 0.95]);
      f.head.rotation.x -= 0.22;
      return;
    }
    default:
  }
}

/** Standing with something in the fist, or a gun held across the chest: how the arms are when they are not talking. */
export function stand(f: Figure, has: Held, gun: THREE.Object3D | null, seed: number): void {
  if (gun) {
    // The butt low on the right, the muzzle up over the left shoulder.
    gun.position.set(0.02, 0.17, 0.27);
    gun.rotation.set(0, Math.PI, 0.5);
    f.hand('R', { at: V(0.13, 0.09, 0.28), fingers: V(-0.5, 0.2, 0.9), palm: V(-0.8, 0.1, -0.3), pole: V(1, -0.6, -0.4) }, 1, [0.6, 0.4, 0.85]);
    f.hand('L', { at: V(-0.13, 0.24, 0.3), fingers: V(0.7, 0.3, 0.6), palm: V(0.1, 0.8, -0.5), pole: V(-0.9, -1, 0) }, 1, [0.5, 0.7, 0.75]);
    return;
  }
  if (has === 'lantern') {
    // Out from the side by its handle, clear of the clothes.
    f.hand('R', { at: V(0.36, 0.03, 0.26), fingers: V(-0.15, -0.2, 1), palm: V(-1, 0, 0), pole: V(0.7, -0.6, -0.8) }, 1, [0.8, 0.9, 0.95]);
    return;
  }
  // Low at the side, the end of it towards the ground ahead; every other one has it over a shoulder.
  if (Math.sin(seed * 9) > 0 && has !== 'biscuit' && has !== 'flask' && has !== 'spear' && has !== 'shovel') {
    f.hand('R', { at: V(0.2, 0.27, 0.23), fingers: V(-0.1, 0.62, 0.8), palm: V(-1, 0, 0), pole: V(0.6, -1, -0.1) }, 1, [0.8, 0.9, 0.95]);
  } else if (has === 'spear' || has === 'shovel') {
    // Its foot on the ground beside them.
    f.hand('R', { at: V(0.34, 0.12, 0.26), fingers: V(-0.1, 0.1, 1), palm: V(-1, 0, 0), pole: V(0.8, -1, -0.2) }, 1, [0.8, 0.9, 0.95]);
  } else {
    f.hand('R', { at: V(0.27, -0.2, 0.1), fingers: V(-0.05, -0.92, -0.35), palm: V(-1, 0, 0), pole: V(0.6, 0.2, -1) }, 1, [0.8, 0.9, 0.95]);
  }
}

/**
 * Somebody talking, at `t` seconds: how far the jaw is open and the brows are up. The jaw opens and
 * closes three or four times a second, wider on stressed syllables, closing for a breath between
 * phrases; the brows lift on the stressed words.
 */
export function speech(t: number, seed: number): { talk: number; emph: number; phrase: number } {
  const syl = Math.max(0, Math.sin(t * 22 + Math.sin(t * 5.3) * 2.2));
  const phrase = Math.sin(t * 1.7 + seed) > -0.75 ? 1 : 0.15;
  const stress = Math.abs(Math.sin(t * 2.9));
  return { talk: (0.08 + Math.pow(syl, 0.7) * (0.35 + 0.3 * stress)) * phrase, emph: Math.max(0, (stress - 0.7) / 0.3) * phrase, phrase };
}
