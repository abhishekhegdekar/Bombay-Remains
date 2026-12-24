import type { Extra } from './company';
import type { Beat, Mark, View } from './blocking';

/**
 * The evenings after: everybody Raj did something for on the way, as the last scene says what became
 * of them. Each has a line of their own and a place in the camp where that line is seen (blocking.ts,
 * BEATS), and is only made if that line will be said.
 */

/** Places in the yard: where people stand, and the way they are looked at, wide and upright. */
const SPOTS = {
  /** In front of the mess, its stoves behind. */
  mess: { at: [9.6, -7.3], from: [11.2, 1.65, -2.9] },
  /** By the doctors' tent. */
  doctors: { at: [2.4, -10.4], from: [0.6, 1.65, -5.9] },
  /** Beside the truck that came in with them. */
  truck: { at: [18.7, -4.0], from: [15.4, 1.7, -0.4] },
  /** At the camp's board. */
  board: { at: [4.6, -6.9], from: [2.9, 1.65, -2.8] },
  /** On the lane in from the gate. */
  lane: { at: [-5.0, -12.6], from: [-6.9, 1.65, -8.2] },
  /** Round the fire barrel. */
  fire: { at: [-2.6, -8.1], from: [-0.7, 1.55, -3.9] },
} as const satisfies Record<string, { at: readonly [number, number]; from: readonly [number, number, number] }>;
type Spot = keyof typeof SPOTS;

/** The `i`th of `n` people at a spot, side by side in a shallow bow, half turned in to the middle. */
function placed(spot: Spot, i: number, n: number, gap: number): Mark {
  const { at, from } = SPOTS[spot];
  const toCam = Math.atan2(from[0] - at[0], from[2] - at[1]);
  const off = (i - (n - 1) / 2) * gap;
  const back = Math.abs(off) * -0.22;
  return {
    at: [at[0] + Math.cos(toCam) * off - Math.sin(toCam) * back, at[1] - Math.sin(toCam) * off - Math.cos(toCam) * back],
    face: toCam - Math.max(-0.75, Math.min(0.75, off * 0.5)),
  };
}

/** The way a spot is looked at, for `n` people: nearer for one, further back for a row of them. */
function views(spot: Spot, n: number, high = 1.12): { view: View; tall: View } {
  const { at, from } = SPOTS[spot];
  const k = 0.62 + n * 0.115;
  const eye = (f: number): [number, number, number] => [at[0] + (from[0] - at[0]) * f, from[1], at[1] + (from[2] - at[1]) * f];
  const look: [number, number, number] = [at[0], high, at[1]];
  return { view: { from: eye(k + 0.1), to: eye(k), look }, tall: { from: eye(k * 1.3 + 0.1), to: eye(k * 1.3), look } };
}

type Family = 'raj' | 'tanvi' | 'lara' | 'dog';
type Holds = Partial<Record<string, Mark['hold']>>;

/** A line at `spot` with `who` in it, in order from left to right: the family by their own names. */
function seen(spot: Spot, who: readonly string[], o: { hold?: Holds; gap?: number; high?: number; hug?: readonly [string, string]; eyes?: Beat['eyes']; radio?: true } = {}): Beat {
  const kin: Partial<Record<Family, Mark | null>> = { raj: null, tanvi: null, lara: null, dog: null };
  const others: Record<string, Mark> = {};
  who.forEach((name, i) => {
    const mark: Mark = { ...placed(spot, i, who.length, o.gap ?? 0.78), ...(o.hold?.[name] ? { hold: o.hold[name] } : {}) };
    if (name in kin) kin[name as Family] = mark;
    else others[name] = mark;
  });
  return { ...kin, survivor: null, crew: null, others, ...(o.radio ? { radio: true as const } : {}), ...(o.hug ? { hug: o.hug } : {}), ...(o.eyes ? { eyes: o.eyes } : {}), ...views(spot, who.length, o.high) };
}

/** Whose looks each has, by the name their line uses. */
const LOOK: Record<string, string> = {
  Anwar: 'Anwar', Pinto: 'Mr Pinto', Bhosale: 'Sergeant Bhosale', Ganpat: 'Ganpat the fisherman', Meera: 'Dr Meera', student1: 'student1', student2: 'student2',
  Agnes: 'Sister Agnes', pupil1: 'pupil1', pupil2: 'pupil2', pupil3: 'pupil3', Kale: 'Vikram Kale', gang1: 'gang1', gang2: 'gang2', Sakharam: 'Sakharam', boatman1: 'gang4', boatman2: 'gang6',
  Imran: 'Imran', brother: 'student2', Sana: 'Sana', Priya: 'Priya', Shalini: 'Shalini', Tara: 'Tara', elder: 'elder', father: 'The father', mother: 'Their mother', Aarav: 'Aarav', younger: 'pupil4',
  Latha: 'Latha', Rohan: 'Rohan', granny: 'grandmother', Sonali: 'Sonali', Kabir: 'Kabir', Bhau: 'Bhau', Nair: 'Nair', Patil: 'Patil kaka', Kaki: 'Patil kaki', Rathod: 'Subedar Rathod', Pawar: 'Naik Pawar',
  Joseph: 'Joseph', Sunita: 'Sunita',
  Mane: 'Vastad Mane', boy1: 'boy1', boy2: 'boy2', boy3: 'boy3', Dona: 'Dona Philomena', Asmita: 'Asmita', ropeman: 'The father', Nalini: 'Nalini Miss', class1: 'class1', class2: 'class2', class3: 'class3', class4: 'class4',
};
const HAS: Partial<Record<string, Extra['has']>> = { Bhau: 'pin', Ganpat: 'spear', Pinto: 'spanner', Pawar: 'rifle', Anwar: 'iron', Joseph: 'flask', Sunita: 'biscuit' };

export const HOME_PEOPLE: Readonly<Record<string, Extra>> = Object.fromEntries(
  Object.entries(LOOK).map(([name, look]) => [name, { look, at: [0, -9] as const, face: 0, later: true as const, ...(HAS[name] ? { has: HAS[name] } : {}) }]),
);

export const HOME_BEATS = {
  homeAnwar: seen('truck', ['Anwar', 'raj'], { hold: { Anwar: 'cheer' } }),
  homeMeera: seen('doctors', ['student1', 'Meera', 'student2']),
  homePinto: seen('truck', ['Pinto', 'tanvi']),
  homeBhosale: seen('lane', ['Pawar', 'Bhosale', 'raj']),
  homeGanpat: seen('mess', ['Ganpat', 'raj']),
  homeAgnes: seen('truck', ['pupil1', 'Agnes', 'pupil2', 'pupil3', 'dog'], { gap: 0.72, high: 0.95 }),
  homeKale: seen('truck', ['gang1', 'Kale', 'gang2'], { gap: 0.9 }),
  homeBoatmen: seen('lane', ['boatman1', 'Sakharam', 'boatman2', 'raj']),
  homeImran: seen('lane', ['Imran', 'brother'], { gap: 0.6 }),
  homeSana: seen('board', ['Sana', 'lara'], { high: 1.0 }),
  homePriya: seen('mess', ['Priya']),
  homeGirls: seen('board', ['Tara', 'lara', 'elder', 'Shalini'], { gap: 0.7, high: 0.95 }),
  homeNote: seen('doctors', ['father', 'mother', 'Aarav', 'younger', 'dog'], { gap: 0.72, high: 0.95 }),
  homeLatha: seen('doctors', ['Latha', 'lara'], { high: 1.0 }),
  homeRohan: seen('truck', ['Rohan', 'granny'], { gap: 0.7, high: 0.95 }),
  homeWedding: seen('mess', ['Bhau', 'Kabir', 'Sonali', 'lara'], { hold: { lara: 'cheer' }, gap: 0.82 }),
  homeCouple: seen('lane', ['Kabir', 'Sonali'], { gap: 0.6 }),
  homeNair: seen('board', ['Nair', 'raj']),
  homePatil: seen('doctors', ['Patil', 'Kaki']),
  homeRathod: seen('lane', ['Rathod', 'Pawar'], { gap: 1.1 }),
  homeMane: seen('mess', ['boy1', 'boy2', 'Mane', 'boy3'], { hold: { boy1: 'hop', boy2: 'hop', boy3: 'hop' }, gap: 0.9 }),
  homeDona: seen('board', ['Dona', 'lara'], { high: 1.0 }),
  homeRope: seen('lane', ['Asmita', 'ropeman'], { gap: 0.8 }),
  homeClass: seen('mess', ['class1', 'class2', 'Nalini', 'class3', 'class4'], { gap: 0.66, high: 0.95 }),
  /** Raj, asking the sentry about somebody. */
  homeAsks: seen('lane', ['raj', 'Pawar'], { gap: 0.95 }),
  /** The one radio he keeps on. */
  homeRadio: seen('fire', ['raj'], { radio: true }),
  /** The board with the names on it. */
  homeBoard: seen('board', ['raj']),
  /** Lara with something to show, or to ask. */
  homeLara: seen('board', ['lara', 'raj'], { high: 0.98 }),
  homeAwake: seen('fire', ['tanvi']),
  homeKitchen: { raj: null, tanvi: null, lara: null, dog: null, survivor: null, crew: null, ...views('mess', 5, 1.2) } as Beat,
  /** All of them at the fire. */
  homeFire: seen('fire', ['Joseph', 'tanvi', 'lara', 'raj', 'dog', 'Sunita'], { gap: 0.74, high: 0.95 }),
  /** Sheru asleep by the warmth of it, and Lara keeping an eye on him. */
  homeDreams: {
    raj: { at: [-0.95, -7.75], face: -1.75 }, lara: { at: [-1.75, -7.7], face: -1.7 }, tanvi: null, survivor: null, crew: null,
    dog: { at: [-2.95, -7.7], face: 1.2, hold: 'lie' },
    view: { from: [-1.5, 1.5, -4.0], to: [-1.65, 1.4, -4.5], look: [-2.0, 0.42, -7.9] }, tall: { from: [-1.7, 1.7, -3.0], to: [-1.8, 1.6, -3.5], look: [-2.0, 0.5, -7.9] },
  } as Beat,
  /** Raj at the wire, looking at the dark road. */
  homeWire: {
    raj: { at: [3.5, 20.7], face: -0.1 }, tanvi: null, lara: null, dog: { at: [4.35, 20.5], face: 0.1 }, survivor: null, crew: null,
    view: { from: [5.6, 1.9, 17.0], to: [5.3, 1.85, 17.4], look: [3.5, 1.15, 22] }, tall: { from: [4.4, 2.0, 16.4], to: [4.3, 1.95, 16.9], look: [3.7, 1.2, 22] },
  } as Beat,
  /** All of them at the wire, and the beacon turning over the valley. */
  homeTower: {
    raj: { at: [2.2, 20.6], face: 0.05 }, lara: { at: [3.0, 20.65], face: 0.05 }, tanvi: { at: [3.75, 20.6], face: -0.05 }, dog: { at: [4.6, 20.45], face: -0.1 }, survivor: null, crew: null,
    view: { from: [6.0, 1.25, 13.2], to: [5.7, 1.25, 13.8], look: [2.6, 1.75, 24] }, tall: { from: [5.0, 1.4, 11.8], to: [4.8, 1.4, 12.4], look: [2.9, 2.0, 24] },
  } as Beat,
  /** The SUV, packed, and all of them by it. */
  homePacked: {
    raj: { at: [-8.3, -3.6], face: 0.9 }, tanvi: { at: [-9.4, -3.1], face: 0.7 }, lara: { at: [-10.3, -2.9], face: 0.5 }, dog: { at: [-7.5, -2.7], face: 0.7 }, survivor: null, crew: null, doors: ['raj', 'tanvi'],
    view: { from: [-4.9, 1.7, 1.4], to: [-5.3, 1.65, 0.9], look: [-9.3, 1.0, -4.0] }, tall: { from: [-5.6, 1.8, 2.6], to: [-5.9, 1.75, 2.1], look: [-9.0, 1.05, -4.0] },
  } as Beat,
} satisfies Record<string, Beat>;
