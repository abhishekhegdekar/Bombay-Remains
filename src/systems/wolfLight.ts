import type { Zombie } from './foot';

/**
 * Little Wolf. It is what Lara called him the day he came along, and there is more to it than she
 * knew: every blow Raj lands wakes something in Sheru. When there is enough of it he can be let go. He
 * howls, and for a few seconds he is all gold, a great wolf of light about him, and he goes from one
 * of the dead to the next.
 *
 * Here is how it fills and how long it lasts. What he does with it is dogJobs.ts (`light`), and how it
 * looks wolfAura.ts. Pure logic.
 */
export const LIGHT = {
  /** What one blow, one of them down, and a blow out of a dodge are worth; 1 is full. */
  hit: 0.035, kill: 0.085, counter: 0.05,
  /** Seconds it burns. */
  lasts: 9,
  /** How far off he goes for them, from Raj; how fast he runs, and from how far off he jumps at one. */
  range: 12, speed: 11, leap: 3.6,
  /** Seconds in the air, and on the ground before the next. */
  flight: 0.34, land: 0.14,
  /** What a blow of his does, and to the ones with a name; how far round it the others are thrown off their feet. */
  bite: 4, named: 3, splash: 2.4,
  /** The ring of light as it wakes: how far, and for how many seconds they reel. */
  burst: 7, reel: 1.6,
  /** Raj's wounds close a little while he stands by it: health a second. */
  mend: 4,
  /** Nobody left to go for: it goes out after this long, and what was not used is kept. */
  idle: 1.8,
} as const;

export class WolfLight {
  /** 0..1. */
  charge = 0;
  /** The first time has been (the scene in which it wakes). */
  woken = false;
  /** Seconds of it left; 0 when it is not lit. */
  left = 0;

  get lit(): boolean {
    return this.left > 0;
  }

  get ready(): boolean {
    return this.woken && this.charge >= 1 && !this.lit;
  }

  /** What Raj did this step (the counts in FootEvents). Sheru's own blows are worth nothing. */
  feed(hits: number, kills: number, counter: boolean): void {
    if (this.lit) return;
    this.charge = Math.min(1, this.charge + hits * LIGHT.hit + kills * LIGHT.kill + (counter ? LIGHT.counter : 0));
  }

  light(): boolean {
    if (!this.ready) return false;
    this.left = LIGHT.lasts;
    return true;
  }

  /** It goes out. Early, some of it is left for next time. */
  out(): void {
    this.charge = this.left > 0 ? Math.min(0.6, (this.left / LIGHT.lasts) * 0.8) : 0;
    this.left = 0;
  }

  step(dt: number): void {
    if (!this.lit) return;
    this.left = Math.max(0, this.left - dt);
    this.charge = this.left / LIGHT.lasts;
    if (this.left === 0) this.charge = 0;
  }
}

/** One of them that he would go for: up, awake, and not just passing. */
export const prey = (z: Zombie): boolean => z.active && z.down === 0 && z.hp > 0 && !z.asleep && !z.by && !z.waiting;

/** Something dead coming for Raj, as Sheru's nose has it: which way, how near (0 far, 1 on him), and whether it is about to strike. */
export interface Danger {
  x: number;
  y: number;
  near: number;
  strike: boolean;
}

export const SENSE = { range: 10, most: 6, unseen: 5 } as const;

/** Who is coming for him, nearest first. The ones that have not noticed him count only when they are close. */
export function dangers(raj: { x: number; y: number }, zombies: readonly Zombie[], out: Danger[]): Danger[] {
  out.length = 0;
  for (const z of zombies) {
    if (!prey(z) || z.stagger > 0.9) continue;
    const d = Math.hypot(z.x - raj.x, z.y - raj.y);
    if (d > SENSE.range || (d > SENSE.unseen && !(z.hunt > 0))) continue;
    out.push({ x: z.x, y: z.y, near: 1 - Math.max(0, d - 1.2) / (SENSE.range - 1.2), strike: z.lunge > 0 || z.act === 'wind' || z.act === 'run' });
  }
  out.sort((a, b) => Number(b.strike) - Number(a.strike) || b.near - a.near);
  if (out.length > SENSE.most) out.length = SENSE.most;
  return out;
}
