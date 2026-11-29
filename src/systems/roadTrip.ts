import type { Scene } from '../data/campaign';

/**
 * Story road-trip systems with no DOM: noise that draws zombies, a pacing director that eases
 * off when the family is hurting, zombies that cling to the SUV, parts that break and get
 * patched, and short road events between drives that move the family's morale.
 */

/** Noise 0..1: horn, crashes, rams and the roof gun add to it; it fades on a quiet road. */
export const NOISE = {
  ram: 0.05,
  shot: 0.07,
  dent: 0.3,
  horn: 0.35,
  shove: 0.12,
  /** Lost per second. */
  fade: 0.07,
  /** Extra zombie spawns at full noise (1.6 = 60% more). */
  draw: 0.6,
};

export function addNoise(noise: number, amount: number): number {
  return Math.min(1, noise + amount);
}

export function fadeNoise(noise: number, dt: number): number {
  return Math.max(0, noise - NOISE.fade * dt);
}

/**
 * The pacing director: how hard the road pushes, from how the drive is going. Hurt (few dents
 * left) or nearly out of fuel, it eases off; untouched for a long stretch, it pushes harder.
 * `clean` is metres since the last dent.
 */
export function directorMul(s: { dents: number; maxDents: number; fuel: number; clean: number }): number {
  const health = s.maxDents > 0 ? s.dents / s.maxDents : 1;
  let k = 1;
  if (health <= 0.4) k -= 0.3;
  else if (health <= 0.6) k -= 0.15;
  if (s.fuel < 0.2) k -= 0.15;
  if (health >= 0.99 && s.clean > 500) k += Math.min(0.25, (s.clean - 500) / 2000);
  return Math.max(0.55, Math.min(1.25, k));
}

/** How many more zombies come: the director's push times what the noise draws in. */
export function zombieMul(director: number, noise: number): number {
  return Math.max(0.5, Math.min(1.8, director * (1 + noise * NOISE.draw)));
}

/** Zombies that grab the SUV instead of going under it. */
export const CLING = {
  /** Chance a rammed walker grabs on instead of falling. */
  chance: 0.22,
  max: 3,
  /** Speed kept for each one hanging on. */
  drag: 0.94,
  /** Seconds between each clinger clawing at the bodywork (bumper wear). */
  clawEvery: 2.6,
  claw: 0.22,
  /** Seconds the SUV must hug the edge of the road to scrape one off. */
  scrapeTime: 0.45,
};

/** Speed multiplier with `n` zombies hanging on. */
export function clingDrag(n: number): number {
  return Math.pow(CLING.drag, Math.max(0, n));
}

/** Parts of the SUV that can break on a hit, and what each one does until it is patched. */
export type Part = 'tyre' | 'lights' | 'radiator';
export const PARTS: Part[] = ['tyre', 'lights', 'radiator'];
export const PART_FX = {
  /** A flat tyre slows steering. */
  tyreSteer: 1.3,
  /** A leaking radiator burns fuel faster. */
  radiatorFuel: 1.3,
  /** Chance a dent breaks a part. */
  breakChance: 0.35,
};

/** The part a dent breaks, if any: `roll` and `pick` are 0..1 random numbers. */
export function breakPart(broken: readonly Part[], roll: number, pick: number): Part | null {
  if (roll >= PART_FX.breakChance) return null;
  const whole = PARTS.filter((p) => !broken.includes(p));
  if (whole.length === 0) return null;
  return whole[Math.min(whole.length - 1, Math.floor(pick * whole.length))]!;
}

export const PART_NAMES: Record<Part, string> = { tyre: 'Front tyre', lights: 'Headlights', radiator: 'Radiator' };

/** Morale 0..100: road events move it; it speeds up or slows down the ability charge. */
export const MORALE_START = 60;
export function moraleCharge(morale: number): number {
  return morale >= 75 ? 1.15 : morale <= 30 ? 0.85 : 1;
}
export function moraleWord(morale: number): string {
  return morale >= 75 ? 'Hopeful' : morale >= 50 ? 'Steady' : morale >= 30 ? 'Tired' : 'Scared';
}

/** A road event: a short scene with a choice, after a drive. */
export interface RoadEvent {
  id: string;
  scene: Scene;
}

export const ROAD_EVENTS: RoadEvent[] = [
  {
    id: 'family',
    scene: {
      bg: 'toll',
      lines: [
        { who: 'narrator', text: 'A family is stuck at an empty toll booth: a scooter with a flat tank, two small children, an old man in a wheelchair.' },
        { who: 'survivor', name: 'The father', text: 'Bhai, just a little petrol. Enough to reach the next town.' },
        { who: 'tanvi', text: 'If we give them fuel, we will be short later.' },
      ],
      choice: {
        prompt: 'What do you do?',
        options: [
          { label: 'Share some fuel', fuel: -0.12, kind: true, morale: 15, reply: [{ who: 'lara', text: 'The little one waved at Sheru!', mood: 'warm' }] },
          { label: 'Tell them about the camps', morale: 5, reply: [{ who: 'survivor', name: 'The father', text: 'North, south or the coast. We will find one. Thank you.' }] },
          { label: 'Drive on', morale: -12, reply: [{ who: 'lara', text: 'Papa, they are still standing there.', mood: 'sad' }] },
        ],
      },
    },
  },
  {
    id: 'pharmacy',
    scene: {
      bg: 'road',
      lines: [
        { who: 'narrator', text: 'A chemist’s shop with its shutter half down. Something moves in the dark inside.' },
        { who: 'tanvi', text: 'There could be medicine in there. Lara’s inhaler, bandages.' },
        { who: 'raj', text: 'There could be a lot of things in there.' },
      ],
      choice: {
        prompt: 'Go in?',
        options: [
          { label: 'Go in quickly', scrap: 12, morale: 10, noise: true, reply: [{ who: 'raj', text: 'Bandages, two inhalers, painkillers. And one of them behind the counter. Go, go!', mood: 'tense' }] },
          { label: 'Not worth it', morale: -4, reply: [{ who: 'tanvi', text: 'You are right. We keep moving.' }] },
        ],
      },
    },
  },
  {
    id: 'wreck',
    scene: {
      bg: 'road',
      lines: [
        { who: 'narrator', text: 'An army jeep on its side in the ditch. The driver is long gone.' },
        { who: 'tanvi', text: 'Its tank looks full. And it has the same tyres as ours.' },
      ],
      choice: {
        prompt: 'What do you take?',
        options: [
          { label: 'Siphon the tank', fuel: 0.2, reply: [{ who: 'tanvi', text: 'Twenty litres. Do not tell me what it tastes like.' }] },
          { label: 'Strip it for parts', fix: true, scrap: 8, reply: [{ who: 'tanvi', text: 'A tyre, a headlight, a radiator hose. The SUV will thank us.', mood: 'warm' }] },
        ],
      },
    },
  },
  {
    id: 'langar',
    scene: {
      bg: 'road',
      lines: [
        { who: 'narrator', text: 'Smoke from a gurdwara by the highway. Two old sewadars are still cooking dal and rotis for anyone who comes.' },
        { who: 'survivor', name: 'Sewadar ji', text: 'Come, sit, eat. Nobody leaves here hungry. Not even today.' },
        { who: 'lara', text: 'Papa, please. I have not eaten since Mumbai.' },
      ],
      choice: {
        prompt: 'Stop and eat?',
        options: [
          { label: 'Sit down and eat', morale: 22, reply: [{ who: 'tanvi', text: 'Hot food. I had forgotten what it was like.', mood: 'warm' }] },
          { label: 'Take rotis for the road', morale: 10, reply: [{ who: 'survivor', name: 'Sewadar ji', text: 'Take, take. And take some for the next family you meet.' }] },
        ],
      },
    },
  },
  {
    id: 'radio',
    scene: {
      bg: 'radio',
      lines: [
        { who: 'narrator', text: 'Static, then a voice on a frequency nobody uses: a ham radio operator, reading out names.' },
        { who: 'survivor', name: 'Radio voice', text: '…safe at the Pune relief centre: Deshmukh family, four people. Iyer, two. Shaikh, five…' },
        { who: 'tanvi', text: 'Raj. Should we send our names? Someone might be listening for us.' },
      ],
      choice: {
        prompt: 'Call in?',
        options: [
          { label: 'Send our names', morale: 14, noise: true, reply: [{ who: 'survivor', name: 'Radio voice', text: 'Raj, Tanvi, Lara and a dog called Sheru. Heard you. Drive safe.', mood: 'warm' }] },
          { label: 'Stay quiet', morale: -3, reply: [{ who: 'raj', text: 'Anyone can listen on that frequency. Even the wrong people.' }] },
        ],
      },
    },
  },
];

/**
 * Which road event, if any, comes after the drive at `driveIndex` (counted from 0 along the
 * route). About every other drive, never the last, never the same one twice in a playthrough.
 */
export function roadEventFor(driveIndex: number, totalDrives: number, seen: readonly string[], seed: number): RoadEvent | null {
  if (driveIndex >= totalDrives - 1) return null;
  if ((driveIndex + seed) % 2 !== 1) return null;
  const left = ROAD_EVENTS.filter((e) => !seen.includes(`ev:${e.id}`));
  if (left.length === 0) return null;
  return left[(driveIndex * 7 + seed) % left.length]!;
}
