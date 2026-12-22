import type * as THREE from 'three';

/**
 * How a moment feels, on every pixel. Two dials, 0 to 1, read by the grade (grade.ts):
 *
 * - **dread**: the infected are close. Colour drains out of the world and the shade turns cold, but
 *   red keeps its strength, so eyes, blood and tail lights are what you see.
 * - **wonder**: a safe road, a good place. Colour is a little fuller and the light a little warmer.
 *
 * They are one shared array, so setting them costs nothing and every material follows at once.
 */
const MOOD = new Float32Array(2);

export const MOOD_PARS = /* glsl */ `uniform vec2 brMood;`;

/** The dials, for three's shader library (see registerAir). */
export const moodUniforms = (): Record<string, THREE.IUniform> => ({ brMood: { value: MOOD } });

export function setMood(dread: number, wonder: number): void {
  MOOD[0] = Math.min(1, Math.max(0, dread));
  MOOD[1] = Math.min(1, Math.max(0, wonder));
}

/**
 * The dials for a moment. `danger` is 0..1 (how close and how many), `safe` is false where the
 * story itself is grim (an outbreak street, a dark mall), so relief never comes there.
 */
export function moodFor(danger: number, safe: boolean): { dread: number; wonder: number } {
  // A lone walker far off is a worry, not a fright: the drain starts late and then comes fast.
  const x = Math.min(1, Math.max(0, (danger - 0.25) / 0.65));
  const dread = x * x * (3 - 2 * x);
  return { dread, wonder: safe ? (1 - dread) * (1 - Math.min(1, danger * 1.5)) : 0 };
}

/** The dark that closes in at the edges of the screen, 0..1: it beats like a heart, faster with fear. */
export class Heart {
  private phase = 0;
  /** True on the frame the first of the two beats lands. */
  beat = false;

  /** `still`: the player asked for less motion, so the dark closes in without beating. */
  step(dt: number, dread: number, still = false): number {
    this.beat = false;
    if (dread < 0.02) {
      this.phase = 0;
      return 0;
    }
    const was = this.phase;
    this.phase = (was + dt * (1.1 + dread * 1.1)) % 1;
    this.beat = was < 0.12 && this.phase >= 0.12;
    if (still) return dread * 0.7;
    // Two beats close together, then a rest.
    const beat = (at: number): number => Math.exp(-(((this.phase - at) / 0.07) ** 2));
    return dread * (0.62 + 0.2 * beat(0.15) + 0.13 * beat(0.38));
  }
}
