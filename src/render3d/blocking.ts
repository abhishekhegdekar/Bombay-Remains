/**
 * Blocking: where people are and what the camera sees on lines that need more than standing in a
 * ring and talking. A line of the script names its beat (`beat` in campaign.ts); the stage puts
 * everyone where the beat has them. Kept free of three.js so that tests can read it.
 */
export type V3 = readonly [x: number, y: number, z: number];

/**
 * How someone is on a beat. By the road and in a house (posed in poses.ts): standing, down on one
 * knee, a palm flat on the ground, sitting (on whatever is `y` high), both arms up, waving, leaning
 * into something heavy, holding a lamp up, counting with a finger, ringing a bell by its rope, jumping on the spot, coughing into a hand;
 * and a dog lying down, chin on his paws. In a bed (see bedroom.ts): asleep, being woken,
 * shaking somebody, sitting up, on its edge.
 */
import { HOME_BEATS } from './homecoming';
import { PAPER_BEATS } from './papers';

export type Hold = 'stand' | 'lie' | 'kneel' | 'palm' | 'sit' | 'cheer' | 'wave' | 'push' | 'lamp' | 'count' | 'ring' | 'hop' | 'cough' | BedHold;
export type BedHold = 'asleep' | 'waking' | 'shake' | 'sitting' | 'edge';
export const IN_BED: ReadonlySet<Hold> = new Set<Hold>(['asleep', 'waking', 'shake', 'sitting', 'edge']);

export interface Mark {
  at: readonly [x: number, z: number];
  /** Radians: 0 faces the camera side (+z). */
  face: number;
  hold?: Hold;
  /** How high the ground is there; for `sit`, the seat, whose feet are on the ground at `floor`. */
  y?: number;
  floor?: number;
  /** They come running from here as the line starts, and take `secs` over it. */
  from?: readonly [x: number, z: number];
  secs?: number;
  /** There and back again, for as long as the line lasts. */
  loop?: boolean;
}

export interface View { from: V3; to: V3; look: V3 }

export interface Beat {
  /** Those named are here like this; null leaves them out of the picture; anyone else is at their mark. */
  raj?: Mark | null;
  tanvi?: Mark | null;
  lara?: Mark | null;
  survivor?: Mark | null;
  dog?: Mark | null;
  /** The ones who ride along, out of the picture. */
  crew?: null;
  /** The same for the others at this stop, by name (company.ts); 'come' brings one of them on, to their own mark. */
  others?: Readonly<Record<string, Mark | 'come' | null>>;
  /** Without one the line gets the shot it would have had, round where everybody is now. */
  view?: View;
  /** The same for an upright screen, where the usual one would lose somebody. */
  tall?: View;
  /** They stay where this puts them for the rest of the scene. */
  keep?: true;
  /** Two of them in each other's arms. */
  hug?: readonly [string, string];
  /** What everybody in it is looking at. */
  eyes?: V3;
  /** The bedside lamp is on. */
  lamp?: boolean;
  /** Doors of the parked SUV that stand open, by whose seat they are for. */
  doors?: readonly ('raj' | 'tanvi' | 'lara' | 'sheru')[];
  /** Raj has the radio up to his ear. */
  radio?: true;
  /** And the tube on the ceiling. */
  tube?: boolean;
  /** The phone by the bed: going off, or lit and still. */
  phone?: 'rings' | 'lit';
}

/** The bed in Raj's flat: its middle, how high the mattress is, and which side each of them sleeps on. */
export const BED = { x: -2.7, z: 0.2, top: 0.66, raj: -2.27, tanvi: -3.13, edge: -1.82 } as const;
/** Where the phone stands on the bedside table. */
export const PHONE_AT: V3 = [-1.47, 0.555, -0.72];

const AWAY = Math.PI;

/** Where the fence of the camp runs, on the side the last battle comes to, and where people stand at it. */
export const FENCE_Z = 22;
export const LINE_Z = 20.2;

/** Somebody has come to the fence, at `x` along it: from inside, across them, at the wire and at whoever came before. */
const arrival = (x: number, others: readonly string[], back = 0): Beat => ({
  others: Object.fromEntries(others.map((n) => [n, 'come'])), keep: true,
  view: { from: [x + 2.0 + back * 0.4, 1.6, LINE_Z - 4.4 - back], to: [x + 1.7 + back * 0.4, 1.55, LINE_Z - 3.9 - back], look: [x - 0.35, 1.02, LINE_Z] },
  tall: { from: [x + 1.0, 1.7, LINE_Z - 5.2 - back], to: [x + 0.8, 1.65, LINE_Z - 4.7 - back], look: [x - 0.1, 1.05, LINE_Z] },
});

const RAJ_ASLEEP: Mark = { at: [BED.raj, 1.07], face: 0.3, hold: 'asleep' };
const TANVI_ASLEEP: Mark = { at: [BED.tanvi, 1.0], face: -0.35, hold: 'asleep' };

/** Sheru, before he is anybody's: flat on the ground under the toll collector's cabin. */
export const BOOTH = { x: 5.7, z: 1.75, w: 2.1, d: 1.5, floor: 0.66 } as const;
const UNDER_BOOTH: Mark = { at: [BOOTH.x - 0.1, BOOTH.z + 0.1], face: -0.95, hold: 'lie' };

export const BEATS = {
  ...HOME_BEATS,
  ...PAPER_BEATS,
  /** 2:47. All of them asleep, one phone on charge. */
  asleep: {
    raj: RAJ_ASLEEP, tanvi: TANVI_ASLEEP, lara: null,
    view: { from: [0.7, 1.75, 2.9], to: [0.25, 1.6, 2.35], look: [-2.35, 0.75, -0.1] },
  },
  /** It goes off beside his head, and he sleeps through it. */
  alert: {
    raj: RAJ_ASLEEP, tanvi: TANVI_ASLEEP, lara: null, phone: 'rings',
    view: { from: [-0.78, 0.96, 0.36], to: [-0.98, 0.88, 0.06], look: [-1.86, 0.68, -0.72] },
    tall: { from: [-0.75, 1.05, 0.62], to: [-0.85, 1.0, 0.45], look: [-1.8, 0.62, -0.72] },
  },
  /** Tanvi has the lamp on and both hands on his shoulder. */
  wake: {
    raj: { ...RAJ_ASLEEP, hold: 'waking' }, tanvi: { at: [BED.tanvi, -0.3], face: 0.55, hold: 'shake' }, lara: null, lamp: true, phone: 'lit',
    view: { from: [-0.05, 1.5, 0.95], to: [-0.45, 1.42, 0.7], look: [-2.75, 0.98, -0.3] },
    tall: { from: [0.35, 1.6, 1.3], to: [0.0, 1.5, 1.1], look: [-2.75, 0.86, -0.3] },
  },
  /** Lara at the foot of the bed; Raj sits up on its edge. */
  child: {
    raj: { at: [BED.edge, 0.35], face: 1.15, hold: 'edge' }, tanvi: { at: [BED.tanvi, -0.3], face: 0.75, hold: 'sitting' }, lara: { at: [-0.72, 1.25], face: -2.0 }, lamp: true, tube: true, phone: 'lit',
    view: { from: [0.95, 1.35, -1.0], to: [0.6, 1.28, -0.7], look: [-1.45, 0.86, 0.75] },
    tall: { from: [1.25, 1.45, -1.3], to: [1.05, 1.4, -1.15], look: [-1.08, 0.82, 0.85] },
  },
  /** On his feet, counting off what they need. */
  up: {
    raj: { at: [-1.12, 0.55], face: 0.75 }, tanvi: { at: [-2.2, 1.95], face: 1.5 }, lara: { at: [-0.15, 1.6], face: -2.35 }, lamp: true, tube: true, phone: 'lit',
    view: { from: [0.75, 1.5, 2.75], to: [0.45, 1.46, 2.35], look: [-1.2, 1.28, 0.3] },
    tall: { from: [0.6, 1.5, 3.0], to: [0.35, 1.46, 2.6], look: [-1.1, 1.2, 0.3] },
  },

  // ---- The staff parking ----
  /** The three of them behind the Colonel's SUV, his name on the wall ahead of it. */
  bay: {
    raj: { at: [0.72, 0.35], face: -2.4 }, tanvi: { at: [1.5, 0.1], face: -2.2 }, lara: { at: [1.15, 0.75], face: -2.4 },
    view: { from: [-2.4, 1.75, 5.2], to: [-2.9, 1.65, 4.3], look: [-1.0, 1.0, -3.6] }, tall: { from: [-2.1, 1.9, 7.2], to: [-2.3, 1.8, 6.4], look: [-0.9, 1.1, -3.6] },
  },
  /** Lara at her door, Tanvi behind her, Raj at the wheel's side. */
  belt: {
    lara: { at: [0.0, -2.7], face: -1.75 }, tanvi: { at: [0.7, -1.75], face: -2.3 }, raj: { at: [0.1, -4.05], face: 0.1 }, doors: ['raj', 'lara'],
    view: { from: [4.0, 1.7, -2.6], to: [3.5, 1.6, -2.75], look: [-0.6, 0.72, -2.9] }, tall: { from: [4.3, 1.75, -2.4], to: [4.1, 1.7, -2.5], look: [-0.2, 0.75, -2.8] },
  },
  /** In at the driver's door: the army set under the dashboard, its dial lit. */
  crackle: {
    raj: null, tanvi: null, lara: null, doors: ['raj'],
    view: { from: [-0.95, 1.45, -3.4], to: [-1.12, 1.36, -3.6], look: [-1.5, 0.92, -4.32] },
  },
  /** And all three at that door, seen from beside the radio they are listening to. */
  major: {
    raj: { at: [0.02, -3.42], face: -1.45 }, tanvi: { at: [0.62, -3.85], face: -1.45 }, lara: { at: [-0.2, -3.95], face: -1.35 }, doors: ['raj'], keep: true, eyes: [-1.6, 1.0, -4.3],
    view: { from: [-2.05, 1.36, -4.2], to: [-1.9, 1.35, -4.14], look: [0, 1.16, -3.66] },
  },

  /** The two of them face to face beside the car, with the talk of where to. */
  whereTo: {
    raj: { at: [0.35, -1.3], face: 1.35 }, tanvi: { at: [1.4, -1.15], face: -1.6 }, lara: { at: [0.75, -0.45], face: -2.9 }, doors: ['raj'], keep: true,
    view: { from: [1.75, 1.55, 1.75], to: [1.7, 1.5, 1.35], look: [0.8, 1.18, -1.3] }, tall: { from: [1.95, 1.65, 2.5], to: [1.9, 1.6, 2.1], look: [0.85, 1.1, -1.3] },
  },

  // ---- The toll plaza ----
  /** Nobody about, but for something under the collector's cabin on the verge. */
  tollEmpty: { dog: UNDER_BOOTH },
  /** Lara has seen him: right in under the floor of it, between its legs. */
  booth: {
    lara: { at: [3.75, 2.75], face: 2.0 }, raj: { at: [2.45, 1.35], face: 1.45 }, tanvi: { at: [1.7, 2.35], face: 1.6 }, crew: null, dog: UNDER_BOOTH,
    view: { from: [4.5, 1.15, 5.9], to: [4.75, 0.95, 5.2], look: [4.8, 0.3, 1.8] }, tall: { from: [4.6, 1.2, 6.9], to: [4.75, 1.05, 6.2], look: [4.75, 0.35, 1.8] },
  },
  /** And out he comes to her, all the way, and stays. */
  puppyOut: {
    lara: { at: [3.4, 2.7], face: 1.8, hold: 'kneel' }, raj: { at: [2.45, 1.35], face: 1.2 }, tanvi: { at: [1.75, 2.45], face: 1.5 }, crew: null, keep: true,
    dog: { at: [4.35, 2.45], face: -1.3, from: [5.55, 1.85], secs: 0.9 },
    view: { from: [4.1, 1.15, 5.6], to: [4.0, 1.0, 5.1], look: [3.9, 0.35, 2.4] }, tall: { from: [4.0, 1.2, 6.6], to: [3.95, 1.1, 6.1], look: [3.85, 0.4, 2.4] },
  },

  // ---- The hospital ----
  /** From the road: one torch in one window, and the three of them looking up at it. */
  sos: {
    raj: { at: [0.9, -0.6], face: AWAY }, tanvi: { at: [-0.25, -0.3], face: AWAY + 0.1 }, lara: { at: [0.35, 0.2], face: AWAY }, dog: { at: [1.6, 0.3], face: AWAY }, crew: null,
    view: { from: [2.7, 1.5, 4.4], to: [2.3, 1.5, 3.4], look: [-0.9, 3.1, -12] }, tall: { from: [1.6, 1.5, 4.8], to: [1.3, 1.5, 3.8], look: [-1.3, 3.2, -12] },
    eyes: [-2, 5.3, -13],
  },
  /** Under the window, the walkie-talkie coming down the wall to them. */
  bandage: {
    raj: { at: [-1.2, -11.7], face: AWAY + 0.7 }, tanvi: { at: [-3.4, -11.6], face: 2.2 }, lara: { at: [-3.0, -10.6], face: AWAY - 0.4 }, dog: { at: [-2.1, -10.3], face: AWAY }, crew: null, keep: true,
    view: { from: [0.4, 1.7, -7.6], to: [0.0, 1.6, -8.2], look: [-2.1, 2.0, -12.6] }, tall: { from: [-0.4, 1.7, -7.0], to: [-0.6, 1.6, -7.6], look: [-2.2, 2.0, -12.6] },
    eyes: [-2.3, 2, -12.7],
  },
  /** Her voice in Raj's hand, and her torch in the window over his head. */
  nurse: {
    raj: { at: [-1.15, -10.9], face: 0.35 }, tanvi: { at: [-2.35, -10.6], face: 1.1 }, lara: { at: [-1.75, -9.9], face: 2.2 }, dog: { at: [-0.2, -10.2], face: -0.9 }, crew: null, keep: true, radio: true,
    view: { from: [0.5, 1.35, -6.6], to: [0.25, 1.35, -7.3], look: [-1.35, 2.35, -11.6] }, tall: { from: [-0.6, 1.4, -5.4], to: [-0.7, 1.4, -6.0], look: [-1.55, 2.5, -11.6] },
  },
  /** Tanvi, and what she has seen by the door. */
  ambulance: {
    tanvi: { at: [0.9, -9.2], face: 1.55 }, raj: { at: [-0.2, -10.1], face: 1.3 }, lara: { at: [-0.9, -9.2], face: 1.5 }, dog: { at: [-0.2, -8.5], face: 1.6 }, crew: null, keep: true,
    view: { from: [-2.6, 1.9, -5.4], to: [-2.0, 1.8, -5.9], look: [6.4, 1.15, -10.6] }, tall: { from: [-2.6, 2.0, -5.6], to: [-2.1, 1.9, -6.0], look: [5.2, 1.3, -10.6] },
  },
  /** Four in one cot, and Lara counting. */
  cot: {
    raj: { at: [1.55, 0.75], face: 0.6 }, tanvi: { at: [1.2, 1.95], face: 1.45 }, lara: { at: [2.3, 2.75], face: AWAY, hold: 'count' }, survivor: { at: [3.35, 1.45], face: -1.0 }, dog: { at: [3.6, 2.9], face: -2.4 }, crew: null, keep: true,
    view: { from: [4.1, 2.25, 3.9], to: [3.75, 2.1, 3.45], look: [2.2, 0.95, 1.75] }, tall: { from: [3.8, 2.4, 4.2], to: [3.5, 2.25, 3.8], look: [2.25, 1.0, 1.8] },
    eyes: [2.35, 0.86, 1.85],
  },

  // ---- Kale ----
  /** Over Raj's shoulder: the pickup across the forecourt and the six of them on their cans. */
  forecourt: {
    raj: { at: [2.1, 1.7], face: 2.35 }, tanvi: null, lara: null, dog: null, crew: null,
    view: { from: [0.2, 1.8, 4.3], to: [0.7, 1.75, 3.8], look: [5.9, 0.75, -1.2] }, tall: { from: [1.6, 1.9, 5.6], to: [1.8, 1.85, 5.0], look: [6.3, 0.9, -1.2] },
  },
  /** From where the SUV is coming from: all of them running for it. */
  scatter: {
    raj: null, tanvi: null, lara: null, dog: null, crew: null, survivor: null,
    others: {
      gun: { at: [9.6, 2.6], face: 0.9, from: [6.5, 0.0], secs: 1.8, hold: 'cheer' }, one: { at: [3.4, 3.4], face: -0.3, from: [4.55, -0.75], secs: 1.8 }, two: { at: [5.7, 3.6], face: 0.1, from: [5.5, -0.2], secs: 1.7 },
      three: { at: [8.0, 3.4], face: 0.3, from: [7.55, -0.1], secs: 1.7 }, four: { at: [11.0, 1.4], face: 1.0, from: [8.5, -0.55], secs: 1.8 }, five: { at: [12.0, 0.2], face: 1.3, from: [9.2, -1.4], secs: 1.8 },
    },
    view: { from: [-4.6, 2.1, -1.4], to: [-1.8, 1.8, -1.5], look: [8.4, 0.9, 0.4] }, tall: { from: [-3.6, 2.2, -1.4], to: [-1.4, 1.9, -1.5], look: [8.0, 1.0, 0.8] },
  },
  /** The jam from one kerb to the other, and the pickup beyond it. */
  jam: {
    raj: { at: [-0.2, 0.3], face: 1.9 }, tanvi: null, lara: null, survivor: null, dog: null, crew: null,
    view: { from: [-3.4, 3.1, 3.9], to: [-2.9, 3.0, 3.3], look: [7.2, 0.35, -3.0] }, tall: { from: [-2.6, 3.3, 4.4], to: [-2.2, 3.2, 3.8], look: [9.5, 0.6, -3.4] },
  },

  // ---- Temples and falls ----
  /** The temple with the state bus stalled before it. */
  stalled: {
    crew: null,
    view: { from: [-2.6, 2.3, 6.2], to: [-2.0, 2.2, 5.4], look: [7.6, 1.9, -7.4] }, tall: { from: [1.4, 2.4, 8.4], to: [1.7, 2.3, 7.6], look: [7.4, 2.2, -8] },
  },
  /** Everyone on the temple steps, arms up. */
  pilgrims: {
    raj: { at: [2.4, -2.6], face: 2.7 }, tanvi: { at: [1.2, -2.2], face: 2.7 }, lara: null, crew: null, dog: null,
    view: { from: [2.2, 1.9, 0.4], to: [2.6, 1.85, -0.4], look: [6.6, 1.5, -10] }, tall: { from: [3.2, 2.0, 0.6], to: [3.4, 1.95, 0], look: [6.2, 1.8, -10] },
  },
  /** Lara, up in the porch, with the rope of the big bell in her hand. */
  bell: {
    lara: { at: [5.26, -11.24], face: 0.5, y: 0.81, hold: 'ring' }, dog: { at: [6.15, -10.75], face: 0.15, y: 0.81 }, raj: null, tanvi: null, survivor: null, crew: null,
    view: { from: [4.7, 1.75, -5.6], to: [4.8, 1.75, -6.4], look: [5.35, 1.45, -11.0] }, tall: { from: [4.6, 1.8, -4.9], to: [4.7, 1.8, -5.7], look: [5.35, 1.5, -11.0] },
  },
  /** Fog, a bell, and one old woman on the end of its rope. */
  ringing: {
    survivor: { at: [5.2, -11.35], face: 0.5, y: 0.81, hold: 'ring' }, raj: { at: [2.6, -4.4], face: 2.65 }, tanvi: null, lara: null, dog: null, crew: null,
    view: { from: [1.2, 1.9, -0.9], to: [1.7, 1.85, -1.8], look: [5.2, 1.75, -10.8] }, tall: { from: [2.4, 2.0, -0.4], to: [2.8, 1.95, -1.3], look: [5.0, 1.9, -10.8] },
  },
  /** The SUV in a cloud of her own steam. */
  steaming: {
    raj: { at: [-13.3, -2.8], face: 2.5 }, tanvi: { at: [-14.9, -3.6], face: 1.9 }, lara: { at: [-11.6, -1.7], face: 3.4 }, dog: { at: [-10.9, -1.5], face: 3.4 }, survivor: null, crew: null,
    view: { from: [-15.2, 1.8, 2.6], to: [-14.9, 1.75, 1.9], look: [-11.6, 1.15, -4.6] }, tall: { from: [-14.4, 1.9, 4.2], to: [-14.2, 1.85, 3.4], look: [-12.4, 1.2, -4.6] },
  },
  /** Lara at the edge of the pool, and the colours over it. */
  rainbowfall: {
    lara: { at: [4.35, -4.9], face: AWAY - 0.25 }, tanvi: { at: [3.45, -4.5], face: AWAY - 0.35 }, dog: { at: [5.2, -4.6], face: AWAY }, raj: null, crew: null,
    view: { from: [2.5, 1.55, -0.3], to: [2.8, 1.5, -0.9], look: [5.6, 2.35, -8.6] }, tall: { from: [3.5, 1.6, 0.6], to: [3.7, 1.55, 0], look: [5.4, 2.6, -8.6] },
  },
  /** At the top of the ghat: Lara with her hand to her mouth, and her mother down beside her. */
  cough: {
    lara: { at: [1.35, 1.35], face: 0.45, hold: 'cough' }, tanvi: { at: [0.72, 1.1], face: 1.15, hold: 'kneel' }, raj: { at: [2.15, 0.85], face: -0.75 }, dog: { at: [2.35, 1.9], face: -1.9 }, crew: null, keep: true,
    view: { from: [2.6, 1.45, 4.3], to: [2.35, 1.35, 3.8], look: [1.3, 0.72, 1.0] }, tall: { from: [2.4, 1.5, 5.0], to: [2.2, 1.4, 4.5], look: [1.35, 0.75, 1.0] },
  },
  /** The courier van over on its side by the railings, its doors open. */
  courier: {
    raj: { at: [-2.4, 0.95], face: -1.3 }, tanvi: null, lara: null, survivor: null, dog: null, crew: null,
    view: { from: [1.3, 1.75, 1.5], to: [0.8, 1.7, 1.7], look: [-6.2, 0.6, 2.7] }, tall: { from: [1.8, 1.8, 0.3], to: [1.4, 1.75, 0.5], look: [-5.4, 0.9, 3.0] },
  },
  /** The priest out in the road with a lamp held up. */
  priest: {
    survivor: { at: [6.4, -4.6], face: -0.75, hold: 'lamp' }, crew: null,
    view: { from: [1.6, 1.75, 1.6], to: [2.2, 1.7, 0.9], look: [6.6, 1.5, -6.0] }, tall: { from: [3.4, 1.8, 2.0], to: [3.7, 1.75, 1.2], look: [6.4, 1.6, -6.0] },
    raj: null, tanvi: null, lara: null, dog: null,
  },
  /** Mohit, across the yard and into his grandfather's arms. */
  mohit: {
    survivor: { at: [3.7, 1.7], face: 1.9 }, others: { Mohit: { at: [4.35, 1.4], face: -1.2, from: [9.6, -3.6], secs: 2.2 } }, hug: ['Mohit', 'survivor'], crew: null,
    view: { from: [2.9, 1.5, 6.1], to: [3.3, 1.4, 5.2], look: [4.3, 0.95, 1.2] }, tall: { from: [3.2, 1.6, 6.9], to: [3.5, 1.5, 6.0], look: [4.3, 1.0, 1.2] },
  },
  /** Somebody running up the road out of the fog, waving. */
  grandson: {
    raj: null, tanvi: null, lara: null, dog: null, crew: null, survivor: { at: [3.6, 2.0], face: 2.2 }, others: { grandson: { at: [5.7, -1.7], face: -0.6, from: [15.5, -5.4], secs: 5, hold: 'cheer' } },
    view: { from: [1.7, 1.7, 3.9], to: [2.1, 1.65, 3.4], look: [7.4, 1.15, -2.2] }, tall: { from: [2.7, 1.7, 4.8], to: [2.9, 1.65, 4.2], look: [6.6, 1.2, -2.2] },
  },

  // ---- The dhaba, over the road ----
  /** From inside the kitchen, over the pot that is still on the fire, at Tanvi on the other side of the counter. */
  chai: {
    tanvi: { at: [0.42, -9.85], face: AWAY + 0.1, y: 0.1 }, lara: { at: [1.5, -9.2], face: AWAY }, raj: { at: [-0.9, -8.2], face: 2.7 }, dog: null, crew: null,
    view: { from: [1.5, 1.82, -13.0], to: [1.35, 1.74, -12.7], look: [0.55, 1.1, -10.4] }, tall: { from: [0.9, 1.85, -13.2], to: [0.85, 1.78, -12.9], look: [0.45, 1.15, -10.4] },
  },
  /** Lara by the jars, and Sheru sitting as nicely as he knows how. */
  biscuits: {
    lara: { at: [2.35, -9.85], face: -0.35, y: 0.1 }, dog: { at: [3.2, -9.55], face: -1.1 }, raj: { at: [1.35, -8.6], face: 2.4 }, tanvi: null, crew: null,
    view: { from: [4.6, 1.35, -6.2], to: [4.3, 1.3, -6.7], look: [2.3, 0.86, -10.0] }, tall: { from: [4.0, 1.4, -5.6], to: [3.8, 1.35, -6.1], look: [2.4, 0.9, -10.0] },
  },
  /** Round the side of the kitchen, at the drum. */
  drum: {
    tanvi: { at: [9.55, -12.35], face: -1.35 }, raj: { at: [8.0, -10.9], face: 2.7 }, lara: null, dog: null, crew: null,
    view: { from: [10.3, 1.7, -7.8], to: [10.1, 1.6, -8.3], look: [8.8, 0.8, -12.4] }, tall: { from: [9.9, 1.8, -7.2], to: [9.8, 1.7, -7.7], look: [8.85, 0.9, -12.4] },
  },

  // ---- The tunnels ----
  /** The slip road round the side of the hill, and what it is shut with. */
  slipgate: {
    raj: { at: [11.2, -7.6], face: 2.6 }, tanvi: { at: [10.1, -7.2], face: 2.4 }, lara: null, dog: null, crew: null,
    view: { from: [8.0, 1.9, -3.2], to: [8.7, 1.8, -4.0], look: [13.4, 1.0, -10.2] }, tall: { from: [10.4, 2.0, -2.4], to: [10.8, 1.9, -3.2], look: [13.2, 1.1, -10.2] },
  },
  /** Near enough to read the board on it, Tanvi's finger under the words. */
  slipsign: {
    tanvi: { at: [11.55, -8.95], face: 2.35 }, raj: null, lara: null, dog: null, crew: null,
    view: { from: [13.4, 1.6, -6.5], to: [13.3, 1.55, -6.9], look: [12.7, 1.3, -9.9] }, tall: { from: [13.1, 1.6, -5.8], to: [13.0, 1.55, -6.2], look: [12.6, 1.3, -9.9] },
  },
  /** Down the slip road at a run, in a turban somebody has sat on. */
  turban: {
    survivor: { at: [-7.0, -2.6], face: 1.5 }, raj: null, tanvi: null, lara: null, dog: null, crew: null, others: { Kabir: { at: [-4.6, -2.7], face: -1.55, from: [8.5, -4.4], secs: 4.6, hold: 'cheer' } }, keep: true,
    view: { from: [-8.9, 1.75, -0.3], to: [-8.6, 1.7, -0.6], look: [0.6, 1.1, -4.2] }, tall: { from: [-8.8, 1.8, -1.2], to: [-8.5, 1.75, -1.4], look: [0, 1.15, -4.0] },
  },
  /** And all the way into her arms. */
  fool: {
    survivor: { at: [-7.0, -2.6], face: 1.5 }, raj: { at: [-9.6, -2.3], face: 1.7 }, tanvi: { at: [-10.2, -1.7], face: 1.7 }, lara: { at: [-9.2, -1.5], face: 1.8 }, dog: { at: [-8.6, -1.1], face: 1.9 }, crew: null, others: { Kabir: { at: [-6.4, -2.6], face: -1.55 } }, hug: ['survivor', 'Kabir'], keep: true,
    view: { from: [-5.0, 1.6, 1.9], to: [-5.3, 1.55, 1.4], look: [-7.0, 1.15, -2.4] }, tall: { from: [-5.6, 1.7, 2.8], to: [-5.8, 1.65, 2.3], look: [-7.0, 1.15, -2.4] },
  },
  /** A voice out of the wireless, and a boy who knows it. */
  hiss: {
    raj: { at: [3.15, -11.5], face: -2.2, hold: 'kneel', y: 0 }, radio: true, tanvi: { at: [0.9, -9.0], face: 2.7 }, lara: { at: [1.4, -9.6], face: 2.8 }, dog: { at: [3.9, -9.8], face: 3.4 }, crew: null,
    survivor: { at: [2.15, -12.15], face: 0.75, y: 0.42 }, keep: true,
    view: { from: [1.2, 1.5, -8.6], to: [1.35, 1.45, -9.0], look: [2.6, 1.1, -12] }, tall: { from: [1.7, 1.6, -7.8], to: [1.8, 1.5, -8.3], look: [2.6, 1.15, -12] },
  },
  /** At the blue house: the boy in the lit doorway, and his grandmother behind him. */
  bluedoor: {
    raj: { at: [2.45, -10.4], face: AWAY + 0.05 }, tanvi: { at: [0.9, -9.0], face: 2.7 }, lara: { at: [1.4, -8.5], face: 2.8 }, dog: { at: [3.6, -8.7], face: 3.4 }, crew: null,
    survivor: { at: [2.15, -12.15], face: 0.1, y: 0.42 }, keep: true,
    view: { from: [5.2, 1.7, -6.6], to: [4.7, 1.65, -7.2], look: [2.2, 1.25, -12] }, tall: { from: [4.4, 1.75, -5.8], to: [4.1, 1.7, -6.4], look: [2.2, 1.35, -12] },
  },
  /** Sonali on the bonnet, shaking the rice out of her hair. */
  bonnet: {
    survivor: { at: [-12.35, -4.05], face: 0.15, y: 1.12, hold: 'sit' }, raj: { at: [-10.4, -2.35], face: -2.2 }, tanvi: { at: [-13.9, -2.4], face: 2.2 }, lara: { at: [-13.2, -1.6], face: 2.7 }, dog: { at: [-11.3, -1.5], face: 3.6 }, crew: null, keep: true,
    view: { from: [-10.6, 1.8, 2.7], to: [-10.9, 1.75, 1.9], look: [-12.3, 1.25, -4] }, tall: { from: [-11.2, 1.9, 3.6], to: [-11.4, 1.85, 2.9], look: [-12.3, 1.3, -4] },
  },

  // ---- Rivers and the sea ----
  /** The boatman's family, sitting on the ghat beside a boat with no oars. */
  boatman: {
    raj: null, tanvi: null, lara: null, dog: null, crew: null, survivor: { at: [3.7, -10.85], face: 0.35, y: 0.42, hold: 'sit' },
    view: { from: [7.8, 1.75, -5.4], to: [7.3, 1.65, -6.1], look: [5.0, 0.55, -11.4] }, tall: { from: [6.6, 1.9, -4.4], to: [6.3, 1.8, -5.0], look: [5.0, 0.7, -11.4] },
  },
  /** The boat afloat again, the boys in it and waving. */
  afloat: {
    raj: { at: [2.4, -10.0], face: 2.6 }, tanvi: { at: [1.3, -9.6], face: 2.4 }, lara: { at: [3.2, -9.3], face: 2.8, hold: 'wave' }, dog: { at: [3.9, -9.5], face: 2.9 }, survivor: { at: [4.9, -10.35], face: -0.5 }, crew: null, keep: true,
    view: { from: [1.4, 2.2, -5.9], to: [1.9, 2.1, -6.6], look: [6.0, -0.1, -16] }, tall: { from: [2.8, 2.4, -5.0], to: [3.1, 2.3, -5.7], look: [6.2, 0, -16] },
    eyes: [7.2, -0.2, -18],
  },
  /** The ferryman handing the children down into his boat, the bus waiting over the water. */
  loading: {
    raj: null, tanvi: null, lara: null, dog: null, crew: null, survivor: { at: [6.25, -14.78], face: -0.85, y: -0.83 },
    view: { from: [1.6, 2.2, -8.2], to: [2.0, 2.05, -8.9], look: [5.2, -0.2, -15.4] }, tall: { from: [3.6, 2.4, -7.0], to: [3.8, 2.3, -7.6], look: [5.2, 0, -15.4] },
  },
  /** The girl on the steps with a little white dog. */
  whitedog: {
    raj: null, tanvi: null, crew: null, lara: { at: [4.55, -8.7], face: 2.6 }, dog: { at: [5.0, -9.55], face: 2.2 }, survivor: null,
    view: { from: [4.6, 1.25, -6.2], to: [4.9, 1.2, -6.7], look: [6.0, 0.45, -10.6] }, tall: { from: [4.3, 1.4, -5.6], to: [4.6, 1.35, -6.1], look: [6.2, 0.7, -10.9] },
  },
  /** Lara and Sheru at the edge of the water, with the boat gone. */
  farewell: {
    lara: { at: [4.35, -9.55], face: AWAY - 0.15, hold: 'wave' }, dog: { at: [5.1, -9.5], face: AWAY - 0.1 }, raj: null, tanvi: null, survivor: null, crew: null,
    view: { from: [2.7, 1.35, -6.1], to: [2.9, 1.3, -6.6], look: [5.0, 0.95, -13.5] }, tall: { from: [3.4, 1.4, -5.6], to: [3.5, 1.35, -6.1], look: [4.8, 1.05, -13.5] },
  },
  /** The first time he sees it: four feet planted, ears up. */
  firstsea: {
    lara: { at: [0.75, -12.3], face: AWAY + 0.45, hold: 'cheer' }, dog: { at: [-0.1, -13.6], face: AWAY + 0.15 }, raj: null, tanvi: null, survivor: null, crew: null,
    view: { from: [2.4, 1.6, -8.7], to: [2.1, 1.5, -9.2], look: [-0.4, 0.55, -16] }, tall: { from: [1.6, 1.6, -8.2], to: [1.4, 1.5, -8.7], look: [0.1, 0.7, -16] },
  },
  /** Halfway over, in their orange jackets, a lantern in the bow. */
  crossing: {
    raj: { at: [2.6, -9.9], face: 2.9 }, tanvi: { at: [1.5, -9.7], face: 2.8 }, lara: { at: [3.4, -9.6], face: AWAY, hold: 'wave' }, dog: { at: [4.0, -9.4], face: AWAY }, survivor: null, crew: null,
    view: { from: [3.6, 2.2, -4.9], to: [3.7, 2.1, -5.7], look: [4.2, 0.55, -20] }, tall: { from: [3.6, 2.3, -4.2], to: [3.7, 2.2, -5.0], look: [4.2, 0.6, -20] },
    eyes: [4.4, 0.2, -20],
  },
  /** One woman and one boat, all her weight against the stern. */
  shove: {
    raj: null, tanvi: null, lara: null, dog: null, crew: null, survivor: { at: [3.02, -9.62], face: 2.64, hold: 'push' },
    view: { from: [7.4, 1.7, -6.2], to: [7.0, 1.6, -6.8], look: [3.9, 0.55, -12.2] }, tall: { from: [7.0, 1.8, -5.2], to: [6.7, 1.7, -5.8], look: [3.5, 0.8, -10.9] },
  },
  /** The girls down off the rocks and over the side. */
  leap: {
    raj: { at: [-1.45, -11.7], face: 2.3 }, tanvi: { at: [1.75, -11.5], face: 2.9 }, lara: null, dog: null, survivor: null, crew: null,
    view: { from: [-2.6, 2.0, -8.4], to: [-2.0, 1.9, -9.0], look: [4.6, 0.15, -17.6] }, tall: { from: [-0.2, 2.1, -7.4], to: [0.2, 2.0, -8.1], look: [4.4, 0.3, -17.6] },
  },
  /** Lara and Sheru, and the first waves either of them has ever chased. */
  waves: {
    raj: null, tanvi: null, survivor: null, crew: null, lara: { at: [-1.6, -15.5], face: 0, from: [0.7, -13.7], secs: 1.7, loop: true, hold: 'cheer' }, dog: { at: [-0.3, -15.9], face: 0, from: [2.0, -14.0], secs: 1.5, loop: true },
    view: { from: [3.1, 1.3, -9.9], to: [2.7, 1.25, -10.4], look: [-0.5, 0.35, -15.6] }, tall: { from: [2.2, 1.4, -8.8], to: [1.9, 1.35, -9.4], look: [-0.3, 0.5, -15.4] },
  },

  // ---- One night in somebody else's house ----
  /** An old man in the headlights with both arms up. */
  headlights: {
    raj: null, tanvi: null, lara: null, dog: null, crew: null, survivor: { at: [-15.2, -4.9], face: 1.5, from: [-16.6, 1.6], secs: 1.8, hold: 'cheer' },
    view: { from: [-6.4, 2.1, -1.2], to: [-6.9, 2.0, -1.5], look: [-15.2, 1.05, -4.9] }, tall: { from: [-7.6, 2.2, -1.0], to: [-8.0, 2.1, -1.3], look: [-15.2, 1.2, -4.9] },
  },
  /** Over the bonnet of the SUV: a dark village, and one lamp in it. */
  onelamp: {
    raj: null, tanvi: null, lara: null, dog: null, survivor: null, crew: null,
    view: { from: [-16.6, 2.5, 0.8], to: [-16.0, 2.35, 0.2], look: [1.0, 1.7, -11.5] }, tall: { from: [-9.5, 2.6, 3.2], to: [-9.0, 2.5, 2.6], look: [0.8, 1.9, -11.5] },
  },
  /** What had hold of the back door, on the road under it. */
  slowone: {
    raj: null, tanvi: null, lara: null, dog: null, survivor: null, crew: null,
    view: { from: [-6.1, 1.35, 0.9], to: [-6.5, 1.2, 0.4], look: [-9.6, 0.5, -3.6] }, tall: { from: [-7.2, 1.5, 2.0], to: [-7.5, 1.35, 1.5], look: [-9.4, 0.7, -3.6] },
  },
  /** Up on the ridge of his own roof, against the sky. */
  onroof: {
    raj: null, tanvi: null, lara: null, dog: null, crew: null, survivor: { at: [2.9, -18], face: -0.35, y: 5.72 }, keep: true,
    view: { from: [-3.4, 1.8, -8.4], to: [-3.0, 1.9, -9.0], look: [2.6, 5.5, -18] }, tall: { from: [0.2, 1.8, -7.6], to: [0.4, 1.9, -8.2], look: [2.7, 5.3, -18] },
  },
  /** The same man from the road, with his gate and his name under him. */
  hisgate: {
    raj: { at: [0.7, -2.6], face: 2.9 }, tanvi: { at: [-0.4, -2.1], face: 2.8 }, lara: { at: [1.5, -2.2], face: AWAY }, dog: { at: [2.3, -1.9], face: AWAY }, crew: null, survivor: { at: [2.9, -18], face: -0.35, y: 5.72 }, keep: true,
    view: { from: [-1.6, 1.6, 2.2], to: [-1.2, 1.6, 1.5], look: [2.3, 2.55, -10] }, tall: { from: [0.2, 1.6, 2.8], to: [0.4, 1.6, 2.2], look: [2.2, 2.9, -10] },
  },
  /** On one knee at his own door, and what he has laid on the step. */
  mace: {
    survivor: { at: [2.7, -10.55], face: AWAY + 0.25, hold: 'kneel' }, raj: { at: [0.2, -8.4], face: 2.5 }, tanvi: { at: [-0.8, -7.9], face: 2.5 }, lara: null, dog: null, crew: null,
    view: { from: [4.9, 1.6, -7.7], to: [4.6, 1.5, -8.2], look: [2.2, 0.85, -11.8] }, tall: { from: [4.2, 1.8, -6.9], to: [4.0, 1.7, -7.4], look: [2.2, 0.95, -11.8] },
  },
  /** Three pairs of shoes for the yellow van. */
  boys: {
    survivor: { at: [6.6, -0.9], face: 1.9, hold: 'wave' }, others: { boy1: { at: [10.6, -3.6], face: 1.5, from: [4.6, -2.6], secs: 2.6 }, boy2: { at: [9.6, -4.5], face: 1.5, from: [3.4, -3.6], secs: 2.8 }, boy3: { at: [8.7, -3.4], face: 1.5, from: [2.0, -2.8], secs: 2.9 } }, raj: null, tanvi: null, lara: null, dog: null, crew: null,
    view: { from: [4.4, 1.9, 3.0], to: [4.9, 1.8, 2.5], look: [9.8, 1.0, -4.6] }, tall: { from: [5.2, 1.9, 3.6], to: [5.6, 1.85, 3.0], look: [9.4, 1.0, -4.4] },
  },
  /** Raj on one knee, his palm on the tar. */
  tar: {
    raj: { at: [1.6, -0.75], face: 0.5, hold: 'palm' }, survivor: { at: [2.95, -0.1], face: -1.75 }, tanvi: { at: [0.2, 0.3], face: 2.1 }, lara: null, dog: null, crew: null,
    view: { from: [3.4, 1.0, 3.2], to: [3.0, 0.85, 2.5], look: [1.8, 0.55, -0.7] }, tall: { from: [3.0, 1.2, 3.9], to: [2.7, 1.05, 3.2], look: [1.9, 0.75, -0.6] },
  },
  /** Six of them and one packet of biscuits, on the step. */
  step: {
    raj: { at: [1.05, -11.25], face: 0.15, y: 0.44, hold: 'sit' }, tanvi: { at: [0.3, -11.25], face: 0.25, y: 0.44, hold: 'sit' }, lara: { at: [1.75, -11.2], face: 0.1, y: 0.44, hold: 'sit' }, survivor: { at: [3.3, -11.25], face: -0.35, y: 0.44, hold: 'sit' }, dog: { at: [1.5, -10.4], face: 0.2 }, crew: null, keep: true,
    view: { from: [3.9, 1.35, -5.9], to: [3.4, 1.25, -6.6], look: [2.0, 0.85, -11.2] }, tall: { from: [2.9, 1.5, -4.6], to: [2.7, 1.4, -5.3], look: [2.0, 0.95, -11.2] },
  },
  /** From ahead of the SUV, back over her bonnet at the lit hall and at what is coming up the road. */
  chased: {
    survivor: null, crew: null,
    view: { from: [-17.4, 2.9, 2.6], to: [-16.6, 2.8, 2.3], look: [2, 0.7, -5.4] }, tall: { from: [-18.6, 3.1, 1.6], to: [-17.8, 3.0, 1.3], look: [2, 1.0, -4.8] },
  },
  /** The road behind them, full from side to side. */
  horde: {
    raj: { at: [0.9, -1.9], face: 1.75 }, tanvi: { at: [1.4, 0.75], face: 1.8 }, lara: null, dog: null, survivor: null, crew: null,
    view: { from: [-2.7, 2.2, 1.8], to: [-2.2, 2.15, 1.4], look: [12, 1.0, -4.4] }, tall: { from: [-1.6, 2.4, 1.6], to: [-1.2, 2.3, 1.3], look: [12, 1.2, -4.4] },
  },
  // ---- The dam: the group is at the near end of it, the gorge to their right ----
  /** Up the river from below the low bridge: everything that is standing on it (or nothing), and the wall behind. */
  lowbridge: {
    view: { from: [207, -26.5, -23], to: [201, -28, -26], look: [160, -39.5, -45] }, tall: { from: [212, -25, -26], to: [206, -26.5, -29], look: [158, -39, -44] },
  },
  /** Along the top of the dam to the little house at the far end, and an old man in a chair at its door. */
  gatehouse: {
    view: { from: [-2.9, 1.8, -87], to: [-3.6, 1.6, -91], look: [-5.0, 1.3, -99.6] }, tall: { from: [-3.2, 1.9, -86], to: [-3.9, 1.7, -90], look: [-5.3, 1.4, -99.6] },
  },
  /** His voice out of the wireless in Raj's hand. */
  wireless: {
    raj: { at: [1.9, 0.9], face: 0.35 }, tanvi: { at: [0.85, 1.1], face: 0.95 }, lara: { at: [1.35, 1.75], face: 2.7 }, dog: { at: [2.7, 1.5], face: -0.9 }, crew: null, radio: true,
    view: { from: [3.7, 1.75, 4.9], to: [3.35, 1.7, 4.2], look: [1.45, 1.3, 0.9] }, tall: { from: [3.1, 1.75, 5.2], to: [2.85, 1.7, 4.6], look: [1.45, 1.25, 0.9] },
  },
  /** The wall from the air over the gorge: three gates shut, and the lake up to the top of them. */
  gates: {
    view: { from: [58, 17, -22], to: [52, 15, -26], look: [-6, -3.5, -58] }, tall: { from: [66, 20, -26], to: [60, 18, -30], look: [-6, -2, -58] },
  },
  /** When it is over: all of them at the edge of the road, and the rainbow over the gorge behind them. */
  rainbow: {
    survivor: { at: [8.9, 0.9], face: -1.35 }, raj: { at: [7.35, -0.35], face: 1.0 }, tanvi: { at: [6.6, 0.45], face: 1.35 }, lara: { at: [8.05, -0.35], face: 0.75 }, dog: { at: [8.2, 2.35], face: 2.4 }, crew: null, keep: true,
    view: { from: [3.7, 1.72, 4.0], to: [4.3, 1.68, 3.6], look: [12, 1.95, -0.6] }, tall: { from: [2.9, 1.75, 4.2], to: [3.5, 1.7, 3.8], look: [12, 1.9, -0.9] },
  },
  /** Close by him in his chair. */
  keeper: {
    view: { from: [-3.9, 1.35, -96.6], to: [-4.2, 1.3, -97.1], look: [-5.6, 1.12, -99.2] }, tall: { from: [-4.1, 1.4, -96.4], to: [-4.4, 1.35, -96.9], look: [-5.6, 1.08, -99.2] },
  },

  // ---- Tiger Point: the station of the ropeway is behind the group on the right, the valley behind them all ----
  /** Over the car park and the rail: cloud as far as there is, and the wire going out over it. */
  overcloud: {
    view: { from: [-1.9, 3.1, 11], to: [-1.4, 2.8, 10], look: [4.4, 2.5, -30] }, tall: { from: [-0.6, 3.1, 11.5], to: [-0.3, 2.9, 10.6], look: [5.2, 2.9, -30] },
  },
  /** Out there beside it: a yellow cabin on a wire, and somebody at every window. */
  cabinfour: {
    view: { from: [18.6, -3.0, -200.6], to: [17.6, -3.3, -202.2], look: [11.7, -4.0, -209.4] }, tall: { from: [19.6, -2.8, -199.4], to: [18.8, -3.1, -200.8], look: [12, -4.0, -209.2] },
  },
  /** From the platform: the plank, its two wheels, and the wire it goes out on. */
  plank: {
    view: { from: [14.4, 2.9, -11.2], to: [14.1, 2.8, -11.7], look: [11.7, 2.95, -15.6] }, tall: { from: [14.5, 3.1, -10.6], to: [14.2, 3.0, -11.1], look: [11.8, 3.0, -15.4] },
  },
  /** Feet on the ground: six of them, and one who tries it out. */
  solidground: {
    raj: null, tanvi: null, lara: null, dog: null, crew: null,
    survivor: { at: [2.7, 1.5], face: -0.1, hold: 'count' },
    view: { from: [1.0, 1.15, 5.6], to: [1.5, 1.1, 5.0], look: [3.3, 0.75, 0.6] }, tall: { from: [2.4, 1.3, 7.2], to: [2.6, 1.25, 6.6], look: [3.3, 0.85, 0.6] },
  },
  /** Om in front of Raj, with something to say. */
  thankyou: {
    survivor: { at: [2.85, 1.55], face: -1.85 }, raj: { at: [1.55, 1.15], face: 1.3, hold: 'kneel' }, tanvi: { at: [0.45, 0.35], face: 1.2 }, lara: { at: [0.75, 1.75], face: 1.5 }, dog: { at: [0.1, 2.3], face: 1.5 }, keep: true,
    view: { from: [1.0, 1.35, 4.1], to: [1.25, 1.25, 3.75], look: [2.5, 0.92, 1.1] }, tall: { from: [1.6, 1.4, 4.9], to: [1.75, 1.3, 4.5], look: [2.3, 0.95, 1.2] },
  },
  /** Asmita at the rail over the valley, looking at a pylon with nothing on this side of it. */
  wireend: {
    raj: { at: [1.55, 1.15], face: 1.3 }, tanvi: { at: [0.9, -10.6], face: 2.2, from: [-0.6, -7], secs: 3.4 }, others: { Asmita: { at: [2.35, -11], face: 3.0 } }, keep: true,
    view: { from: [0.7, 1.95, -6.9], to: [0.9, 1.85, -7.4], look: [4.8, 2.2, -40] }, tall: { from: [1.3, 2.0, -6.4], to: [1.4, 1.9, -6.9], look: [4.6, 2.4, -40] },
  },
  /** The two of them there, against the cloud. */
  empty: {
    tanvi: { at: [1.4, -10.75], face: 1.5 }, others: { Asmita: { at: [2.35, -11], face: -1.35 } }, keep: true,
    view: { from: [1.1, 1.62, -7.9], to: [1.3, 1.6, -8.3], look: [2.15, 1.32, -11.4] }, tall: { from: [1.35, 1.65, -7.4], to: [1.5, 1.62, -7.8], look: [1.95, 1.2, -11] },
  },

  // ---- Jaitapur: the light over the headland, and the boats that came in by it ----
  /** From the grass, up at the tower with its light going round. */
  beacon: {
    view: { from: [8.4, 1.1, -10.6], to: [7.6, 1.0, -11.6], look: [2.2, 5.0, -31.5] }, tall: { from: [5.6, 1.1, -9.4], to: [5.3, 1.05, -10.2], look: [3.4, 5.6, -31.5] },
  },
  /** The same light, nearer, as it goes. */
  lightout: {
    view: { from: [0.4, 1.7, -15.2], to: [0.7, 1.8, -16.4], look: [3.2, 6.4, -31.5] }, tall: { from: [1.4, 1.7, -14.6], to: [1.6, 1.8, -15.6], look: [3.4, 6.2, -31.5] },
  },
  /** Over the edge of the rocks: three boats with their lamps lit, and the light standing over them. */
  boatsin: {
    raj: null, tanvi: null, lara: null, dog: null, crew: null, survivor: null,
    view: { from: [-11.5, 3.4, -25.5], to: [-10.2, 3.2, -26.4], look: [-6.4, 0.2, -44] }, tall: { from: [-9.4, 4.4, -24.5], to: [-8.6, 4.2, -25.3], look: [-6.6, 0.9, -44] },
  },
  /** Nalini Miss with a finger out, and as many of them as will stand still. */
  counted: {
    survivor: { at: [3.2, -0.55], face: 2.2, hold: 'count' }, raj: { at: [1.0, 0.6], face: 2.2 },
    view: { from: [1.15, 1.5, -1.0], to: [1.45, 1.45, -1.15], look: [4.6, 0.95, -1.75] }, tall: { from: [1.0, 1.65, -0.9], to: [1.25, 1.6, -1.05], look: [4.1, 0.95, -1.7] },
  },

  // ---- The night drive, in the SUV's own frame: nose to -z, Raj on the right ----
  /** From ahead of her: two headlights on an empty road. */
  highway: {
    view: { from: [5.6, 2.3, -11.5], to: [4.6, 1.9, -9.2], look: [-0.4, 0.95, 1] }, tall: { from: [3.4, 2.3, -13.5], to: [2.9, 2.0, -11], look: [0.2, 1.0, 1] },
  },
  /** From between the front seats: Lara with her head on Sheru. */
  dozing: {
    view: { from: [0.03, 1.8, -0.1], to: [0.07, 1.73, 0.0], look: [-0.15, 0.99, 0.86] }, tall: { from: [-0.08, 1.84, -0.36], to: [-0.05, 1.8, -0.26], look: [-0.08, 1.03, 0.88] },
  },
  /** Back along her side: a car comes up behind, flashes twice, and pulls out to pass. */
  flash: {
    view: { from: [4.9, 2.1, -7.6], to: [4.6, 2.0, -7.0], look: [1.3, 0.85, 6] }, tall: { from: [3.4, 2.2, -9.4], to: [3.2, 2.1, -8.8], look: [1.6, 0.9, 6] },
  },
  /** Alongside, the paper in its windscreen. */
  taped: {
    view: { from: [2.75, 1.62, -2.5], to: [2.85, 1.52, -1.7], look: [3.02, 1.12, 1] }, tall: { from: [2.75, 1.66, -3.2], to: [2.85, 1.56, -2.4], look: [3.02, 1.14, 1] },
  },
  /** Across the bench: Lara's nose against the window, and the other car's lamps on the far side of it. */
  pressed: {
    view: { from: [0.0, 1.58, 0.0], to: [0.05, 1.55, 0.06], look: [0.7, 1.32, 0.84] }, tall: { from: [-0.02, 1.6, -0.06], to: [0.03, 1.57, 0], look: [0.68, 1.3, 0.82] },
  },
  /** She turns round to tell them, one hand still on the glass. */
  glass: {
    view: { from: [0.0, 1.6, 0.04], to: [0.05, 1.57, 0.1], look: [0.6, 1.3, 0.8] },
  },
  /** Sheru up on the bench, hackles and all. */
  growl: {
    view: { from: [0.02, 1.62, -0.48], to: [0.02, 1.6, -0.4], look: [0.1, 1.36, 0.8] }, tall: { from: [0.02, 1.6, -0.66], to: [0.02, 1.58, -0.58], look: [-0.02, 1.34, 0.7] },
  },
  /** Over their shoulders and out through the windscreen, at what is standing in the light. */
  eyes: {
    view: { from: [0, 1.62, 0.62], to: [0, 1.6, 0.4], look: [0, 1.28, -8] }, tall: { from: [0, 1.62, 0.7], to: [0, 1.6, 0.55], look: [0, 1.3, -8] },
  },

  // ---- The last night: everyone who comes to the fence, and the morning after ----
  /** The form off the lorry, under a lamp on somebody's table. */
  form: { view: { from: [-13.0, 1.72, 13.42], to: [-13.0, 1.5, 13.3], look: [-13.0, 0.78, 12.98] }, tall: { from: [-13.0, 1.9, 13.5], to: [-13.0, 1.7, 13.4], look: [-13.0, 0.78, 13.02] } },
  /** The fence in the dark, and the first of them walking up to it. */
  fence: {
    others: { Bhau: 'come', Joseph: 'come', Sunita: 'come', Pawar: 'come' }, keep: true,
    view: { from: [15.2, 2.0, 11.4], to: [15.9, 1.9, 12.2], look: [20.4, 0.95, 19.4] }, tall: { from: [16.0, 2.3, 9.6], to: [16.4, 2.2, 10.4], look: [20.4, 1.0, 20] },
  },
  kale: arrival(-3.6, ['Kale', 'gang1', 'gang2', 'gang3', 'gang4', 'gang5'], 1.3),
  bhosale: arrival(-1.4, ['Bhosale']),
  rathod: arrival(0.3, ['Rathod'], -0.3),
  mane: arrival(2.6, ['Mane', 'boy1', 'boy2', 'boy3'], 0.5),
  nair: arrival(5.0, ['Nair']),
  pinto: arrival(6.5, ['Pinto']),
  anwar: arrival(8.0, ['Anwar']),
  ganpat: arrival(9.5, ['Ganpat']),
  patil: arrival(11.7, ['Patil'], 1.4),
  bride: arrival(14.5, ['Kabir', 'Sonali']),
  latha: arrival(16.4, ['Latha']),
  /** Sunrise, from inside the wire, over the two of them at what lies along it. */
  tide: {
    raj: { at: [3.5, 20.7], face: -0.15 }, tanvi: { at: [2.75, 20.75], face: 0.1 }, survivor: { at: [6.4, 20.5], face: -0.3 }, lara: null, dog: null, crew: null,
    view: { from: [6.6, 2.5, 15.2], to: [6.1, 2.35, 15.9], look: [1.9, 0.55, 24] }, tall: { from: [4.6, 2.6, 14.6], to: [4.4, 2.5, 15.3], look: [3.1, 0.7, 24] },
  },
  /** Lara and Sheru come out to them, and it is morning. */
  sunrise: {
    raj: { at: [3.7, 20.4], face: -2.3 }, tanvi: { at: [2.85, 20.55], face: 2.75 }, lara: { at: [2.75, 19.35], face: 0.25 }, dog: { at: [1.9, 19.2], face: 0.5 }, survivor: { at: [6.6, 20.5], face: -0.3 }, crew: null, hug: ['lara', 'tanvi'],
    view: { from: [-0.6, 1.45, 17.4], to: [-0.3, 1.4, 17.6], look: [2.9, 0.95, 20.1] }, tall: { from: [0.0, 1.6, 15.6], to: [0.2, 1.55, 15.9], look: [2.9, 0.95, 20.1] },
  },
  itsMorning: {
    raj: { at: [3.7, 20.4], face: -2.3 }, tanvi: { at: [2.85, 20.55], face: 2.75 }, lara: { at: [2.75, 19.35], face: 0.25 }, dog: { at: [1.9, 19.2], face: 0.5 }, survivor: { at: [6.6, 20.5], face: -0.3 }, crew: null,
    view: { from: [-0.3, 1.4, 17.6], to: [0.0, 1.4, 17.8], look: [3.0, 1.05, 20.2] }, tall: { from: [0.2, 1.55, 15.9], to: [0.4, 1.5, 16.2], look: [2.9, 0.95, 20.1] },
  },
  /** A very old lady at her gate, with a lamp. */
  gate: {
    raj: null, tanvi: null, lara: null, dog: null, crew: null, survivor: { at: [2.2, -9.2], face: 0.35, hold: 'lamp' },
    view: { from: [4.9, 1.6, -4.4], to: [4.4, 1.55, -5.3], look: [2.2, 1.3, -9.4] }, tall: { from: [4.0, 1.7, -3.8], to: [3.7, 1.6, -4.7], look: [2.2, 1.35, -9.4] },
  },
} satisfies Record<string, Beat>;

export type BeatName = keyof typeof BEATS;
