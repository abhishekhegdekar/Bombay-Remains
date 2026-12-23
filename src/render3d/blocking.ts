/**
 * Blocking: where people are and what the camera sees on lines that need more than standing in a
 * ring and talking. A line of the script names its beat (`beat` in campaign.ts); the stage puts
 * everyone where the beat has them. Kept free of three.js so that tests can read it.
 */
export type V3 = readonly [x: number, y: number, z: number];

/** How someone is on a beat. All but `stand` and `kneel` are for a bed (see bedroom.ts). */
export type Hold = 'stand' | 'kneel' | 'asleep' | 'waking' | 'shake' | 'sitting' | 'edge';

export interface Mark {
  at: readonly [x: number, z: number];
  /** Radians: 0 faces the camera side (+z). */
  face: number;
  hold?: Hold;
}

export interface View { from: V3; to: V3; look: V3 }

export interface Beat {
  /** Those named are here like this; null leaves them out of the picture; anyone else is at their mark. */
  raj?: Mark | null;
  tanvi?: Mark | null;
  lara?: Mark | null;
  view: View;
  /** The same for an upright screen, where the usual one would lose somebody. */
  tall?: View;
  /** The bedside lamp is on. */
  lamp?: boolean;
  /** And the tube on the ceiling. */
  tube?: boolean;
  /** The phone by the bed: going off, or lit and still. */
  phone?: 'rings' | 'lit';
}

/** The bed in Raj's flat: its middle, how high the mattress is, and which side each of them sleeps on. */
export const BED = { x: -2.7, z: 0.2, top: 0.66, raj: -2.27, tanvi: -3.13, edge: -1.82 } as const;
/** Where the phone stands on the bedside table. */
export const PHONE_AT: V3 = [-1.47, 0.555, -0.72];

const RAJ_ASLEEP: Mark = { at: [BED.raj, 1.07], face: 0.3, hold: 'asleep' };
const TANVI_ASLEEP: Mark = { at: [BED.tanvi, 1.0], face: -0.35, hold: 'asleep' };

export const BEATS = {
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
} satisfies Record<string, Beat>;

export type BeatName = keyof typeof BEATS;
