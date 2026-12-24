/**
 * The sound direction for each cut scene: when each effect plays, how loud the music sits under
 * it, and which background beds run. Pure data and rules, kept free of Web Audio so it can be tested.
 *
 * Before this, a cut scene fired one effect at its first frame and left the calm menu music and a
 * rain bed running at full under everything: the ship's horn, fifteen seconds of sirens and the
 * phone alerts all landed on top of the music's melody. Now each effect has its moment, the music
 * steps back while one plays, and the beds follow the shot (no rain on a dry morning).
 */
import type { AmbienceMix } from './ambience';

export type CineName = 'prologue' | 'opening' | 'announce' | 'escape' | 'arrival' | 'gates' | 'menu' | 'epilogue' | 'tower' | 'dam' | 'lamp' | 'rope' | 'wolf';

/** A set-piece sound (Sfx.setPiece kind) at a time in the scene, seconds. */
export interface CineCue {
  at: number;
  piece: string;
  /** How long it is heard, seconds: the music stays lowered for this long. */
  len: number;
}

/** The prologue's shots start at these times (see prologue.ts SHOT_AT). */
const SHOTS = [0, 9.5, 18, 27, 36, 48];

/** The rain of the siren night starts over the dark city, so the prologue and the opening are one night. */
export const RAIN_AT = 50.5;

/** Moments in the prologue, seconds: the sheet that sits up, the leap at the lens, the last shot at the Gateway and its two rounds. */
export const PROLOGUE_AT = {
  sitUp: 25.0,
  chase: 31.6,
  lunge: 35.1,
  line: 45.3,
  shots: [46.0, 46.75],
} as const;

/**
 * The opening, seconds: its first line is spoken, the shot up the house, the shot in on Raj's window,
 * and the moment every phone in the building goes off.
 */
export const OPENING_AT = { told: 0.9, house: 16, close: 21, phones: 21.6, end: 26 } as const;

/**
 * The courtyard, seconds: the balconies, the family and the order to leave on Raj's phone, the gate and
 * what comes in by it.
 */
export const ANNOUNCE_AT = { balconies: 4.8, family: 9.4, order: 9.9, gate: 16.4, comes: 13.2, turn: 17.8, end: 20.4 } as const;

/**
 * The escape's beats, seconds: its shots and the moments in them. The picture (escapeScene.ts) and the
 * sound below read the same list, so a crash is heard on the frame it is seen.
 */
export const ESCAPE_AT = {
  /** Shots, by when they start: the key, the headlamps, they turn, the window, the wheels, through them, outside, away. */
  key: 3.4,
  lamps: 6.0,
  turn: 7.6,
  window: 10.4,
  wheels: 12.4,
  push: 13.9,
  street: 16.0,
  road: 20.2,
  end: 25,
  /** Moments: the starter's first try, the engine catching, the face at the glass, the barrier. */
  cough: 4.3,
  catch: 6.7,
  slam: 11.0,
  burst: 16.7,
} as const;

/** The arrival at the camp, seconds: its shots, when the SUV stops, when they notice it, when the beacon crosses them. */
export const ARRIVAL_AT = {
  cab: 4.4,
  gate: 7.2,
  turn: 11.0,
  tower: 14.8,
  wide: 17.6,
  end: 22.5,
  stop: 10.6,
  notice: 11.5,
  sweep: 19.4,
} as const;

/** The gates opening, seconds: its shots, the lamps, the gate's run back and shut, the SUV's drive in. */
export const GATES_AT = {
  reel: 2.9,
  faces: 5.4,
  gate: 7.4,
  inside: 10.8,
  out: 16.0,
  wide: 20.6,
  end: 25.5,
  power: 1.4,
  open: 7.7,
  opened: 10.3,
  drive: 9.7,
  parked: 14.6,
  shut: 13.7,
  slam: 15.5,
} as const;

/**
 * The top of the relay tower (towerScene.ts), seconds: its shots, the beacon catching, the sun over
 * the hills, each far mast that answers, and the ride down the wire.
 */
export const TOWER_AT = {
  rise: 3.6,
  answers: 12.4,
  face: 21.4,
  ride: 25.4,
  end: 33,
  beacon: 0.7,
  sun: 6.2,
  replies: [13.2, 14.6, 16.4, 17.3, 18.7, 19.5, 20.3],
} as const;

/**
 * Little Wolf, seconds: Raj goes down, Sheru stands over him, the howl, the light going out from him, the
 * two of them afterwards. (It is played where they are, wolfFilm.ts.)
 */
export const WOLF_AT = { stand: 3.4, howl: 6.4, wake: 9.4, after: 12.6, end: 16.4 } as const;

/**
 * The dam (damFilm.ts), seconds: the last gate giving way under Raj's hands, the wall of water as they
 * see it from the river bed, down the gorge with it, the low bridge, the old man at his door, and the
 * afternoon after it.
 */
export const DAM_AT = {
  give: 2.4,
  open: 4.6,
  bed: 4.2,
  gorge: 8.9,
  bridge: 11.2,
  strike: 12.2,
  door: 16.4,
  after: 20.8,
  end: 29.6,
} as const;

/**
 * The lamp at Jaitapur (lampScene.ts), seconds: the last boat at the jetty, the light finding a hull
 * out there, along it to her name and her rail, where a loose box goes over the side, the shore as they see it from her deck, the dark while
 * she goes by, and the lamp lit again.
 */
export const LAMP_AT = {
  found: 6.4,
  hull: 8.6,
  name: 11.2,
  turn: 14.2,
  slip: 14.7,
  rail: 17,
  over: 19.2,
  cover: 21.6,
  dark: 22.6,
  again: 27.4,
  lit: 28.6,
  end: 33,
} as const;

/**
 * The last of the wire at Tiger Point, seconds: the cabin comes in; each strand that goes, and lets it
 * down a hand's breadth; the first of the six jumps, and how long after each other they do; Raj; the
 * wire parts; the cabin goes into the cloud; nobody speaks; somebody does; all of them at the rail.
 */
export const ROPE_AT = {
  dock: 4.2,
  strands: [5.1, 7.4],
  jump: 5.5,
  every: 0.72,
  raj: 9.9,
  part: 11.4,
  down: 12.8,
  into: 15,
  still: 17.4,
  again: 20.4,
  rail: 23.4,
  end: 30.5,
} as const;

export const CINE_CUES: Record<CineName, CineCue[]> = {
  // Docks: a ship's horn out on the water. Hospital: one ambulance. Trains: a horn as one pulls in.
  // The Gateway: the army helicopter over the crowd. The blackout: the city's hum dying.
  prologue: [
    { at: 1.2, piece: 'horn', len: 3.2 },
    { at: 19, piece: 'ambulance', len: 4 },
    { at: PROLOGUE_AT.sitUp + 0.1, piece: 'zombie-idle', len: 1.6 },
    { at: 28.2, piece: 'train', len: 3 },
    { at: PROLOGUE_AT.chase + 0.4, piece: 'zombie-groan', len: 1.5 },
    { at: PROLOGUE_AT.lunge, piece: 'zombie-attack', len: 0.8 },
    { at: 38.5, piece: 'helicopter', len: 6 },
    ...PROLOGUE_AT.shots.map((at) => ({ at, piece: 'shot', len: 0.6 })),
    { at: PROLOGUE_AT.shots[1] + 0.62, piece: 'shriek', len: 0.7 },
    { at: 53, piece: 'powerdown', len: 2.5 },
  ],
  // A siren far off, the patrol car going by under the camera, then quiet before the phones: two waves
  // of them, as they wake floor by floor.
  opening: [
    { at: 9.4, piece: 'siren', len: 5 },
    { at: 14.4, piece: 'zombie-groan', len: 1.5 },
    { at: OPENING_AT.phones, piece: 'phones', len: 2 },
    { at: OPENING_AT.phones + 2.1, piece: 'phones', len: 2 },
  ],
  // Police lights going past in the street below the courtyard; what is at the gate is heard first.
  announce: [
    { at: 5.4, piece: 'siren', len: 4.4 },
    { at: ANNOUNCE_AT.gate + 0.5, piece: 'zombie-groan', len: 1.5 },
  ],
  escape: [
    { at: 1.0, piece: 'zombie-idle', len: 1.6 },
    { at: ESCAPE_AT.cough, piece: 'starter', len: 1.1 },
    { at: ESCAPE_AT.catch - 0.75, piece: 'ignite', len: 0.95 },
    { at: ESCAPE_AT.catch + 1.1, piece: 'zombie-groan', len: 1.5 },
    { at: ESCAPE_AT.slam, piece: 'slam', len: 0.55 },
    { at: ESCAPE_AT.slam + 0.55, piece: 'zombie-attack', len: 0.8 },
    { at: ESCAPE_AT.wheels + 0.05, piece: 'squeal', len: 0.54 },
    { at: ESCAPE_AT.wheels + 0.6, piece: 'squeal', len: 0.54 },
    { at: ESCAPE_AT.push + 0.75, piece: 'zombie-hit', len: 0.55 },
    { at: ESCAPE_AT.push + 1.4, piece: 'zombie-hit', len: 0.55 },
    { at: ESCAPE_AT.burst, piece: 'crash', len: 1.2 },
    { at: ESCAPE_AT.burst + 1.7, piece: 'squeal', len: 0.54 },
    { at: ESCAPE_AT.road + 0.6, piece: 'shriek', len: 0.9 },
    { at: ESCAPE_AT.road + 2.2, piece: 'siren', len: 2.4 },
  ],
  arrival: [
    { at: ARRIVAL_AT.gate + 1.3, piece: 'zombie-idle', len: 1.6 },
    { at: ARRIVAL_AT.stop - 0.5, piece: 'brake', len: 0.8 },
    { at: ARRIVAL_AT.notice + 0.3, piece: 'zombie-groan', len: 1.5 },
    { at: ARRIVAL_AT.notice + 2.0, piece: 'zombie-attack', len: 0.8 },
    { at: ARRIVAL_AT.wide + 1.0, piece: 'shriek', len: 0.9 },
  ],
  gates: [
    { at: GATES_AT.power - 1.0, piece: 'generator', len: 0.95 },
    { at: GATES_AT.power, piece: 'floods', len: 0.6 },
    { at: GATES_AT.power + 0.7, piece: 'zombie-groan', len: 1.5 },
    { at: GATES_AT.reel + 0.8, piece: 'shriek', len: 0.9 },
    { at: GATES_AT.open, piece: 'gate-roll', len: GATES_AT.opened - GATES_AT.open },
    { at: GATES_AT.shut, piece: 'gate-roll', len: GATES_AT.slam - GATES_AT.shut },
    { at: GATES_AT.slam, piece: 'gate-slam', len: 0.8 },
  ],
  // The lamps strike, then the first voice for months, and the others after it; the wire sings under him at the end.
  tower: [
    { at: TOWER_AT.beacon, piece: 'floods', len: 0.6 },
    { at: 2.2, piece: 'radio-in', len: 1 },
    ...[0, 1, 2, 4, 6].map((i) => ({ at: TOWER_AT.replies[i]! - 0.05, piece: 'radio-in', len: 0.8 })),
    { at: TOWER_AT.ride + 0.1, piece: 'zip', len: 1.6 },
  ],
  // The siren is still going when it starts; the gate, then the water, that gets nearer until it is on top of the lens.
  dam: [
    { at: 0.1, piece: 'siren', len: 2 },
    { at: DAM_AT.give - 0.2, piece: 'floodgate', len: 2 },
    { at: DAM_AT.bed + 0.2, piece: 'flood', len: 3 },
    { at: DAM_AT.bed + 3.2, piece: 'zombie-groan', len: 1.5 },
    { at: DAM_AT.gorge + 0.2, piece: 'flood', len: 3 },
    { at: DAM_AT.strike, piece: 'crash', len: 1.2 },
  ],
  // The boat bumping the jetty; what is on the ship as the light goes along it; them going over the side.
  lamp: [
    { at: 2.6, piece: 'bump', len: 0.7 },
    { at: LAMP_AT.hull + 0.3, piece: 'shipgroan', len: 3.4 },
    { at: LAMP_AT.turn - 0.3, piece: 'zombie-groan', len: 1.5 },
    { at: LAMP_AT.slip + 1, piece: 'steelfall', len: 0.7 },
    { at: LAMP_AT.slip + 2.2, piece: 'splash', len: 0.6 },
    { at: LAMP_AT.over, piece: 'zombie-attack', len: 0.8 },
    { at: LAMP_AT.over + 1.1, piece: 'splash', len: 0.6 },
    { at: LAMP_AT.over + 1.75, piece: 'splash', len: 0.6 },
    { at: LAMP_AT.cover, piece: 'shutter', len: 0.6 },
    { at: LAMP_AT.dark + 0.8, piece: 'shipgroan', len: 3.4 },
    { at: LAMP_AT.lit - 0.2, piece: 'lamplit', len: 1.2 },
  ],
  wolf: [
    { at: 0.5, piece: 'zombie-attack', len: 0.8 },
    { at: 1.9, piece: 'zombie-groan', len: 1.4 },
    { at: WOLF_AT.stand + 0.5, piece: 'dog-growl', len: 1.1 },
    { at: WOLF_AT.stand + 1.9, piece: 'dog-bark', len: 0.6 },
    { at: WOLF_AT.howl + 0.4, piece: 'howl', len: 2.4 },
    { at: WOLF_AT.wake + 0.1, piece: 'wolfwake', len: 1.8 },
  ],
  rope: [
    { at: 0.4, piece: 'winch', len: 3 },
    { at: ROPE_AT.dock, piece: 'cabinbump', len: 0.6 },
    { at: ROPE_AT.strands[0], piece: 'strand', len: 0.8 },
    { at: ROPE_AT.strands[1], piece: 'strand', len: 0.8 },
    { at: ROPE_AT.part, piece: 'wirepart', len: 2.4 },
    { at: ROPE_AT.into, piece: 'intocloud', len: 1.6 },
  ],
  menu: [],
  epilogue: [],
};

/** Cues whose start falls in (from, to]: call once a frame with the last and current scene time. */
export function cuesBetween(kind: CineName, from: number, to: number): CineCue[] {
  return CINE_CUES[kind].filter((c) => c.at > from && c.at <= to);
}

/** How loud the music sits in this scene at time t, 0..1 of its normal level. */
export function cineMusic(kind: CineName, t: number): number {
  // The ending has its own music, at full.
  if (kind === 'epilogue' || kind === 'menu') return 1;
  // Up on the tower it swells as the picture opens out.
  // Under captions and effects the music is a bed, not a tune to follow.
  let base = kind === 'tower' ? (t < TOWER_AT.rise ? 0.6 : 1) : kind === 'dam' ? (t < DAM_AT.after ? 0.75 : 1) : kind === 'lamp' ? (t < LAMP_AT.again ? 0.45 : 1) : kind === 'rope' ? (t < ROPE_AT.part ? 0.7 : t < ROPE_AT.again ? 0.05 : 1) : kind === 'wolf' ? (t < WOLF_AT.howl ? 0.35 : t < WOLF_AT.wake ? 0.12 : 1) : kind === 'prologue' ? 0.6 : kind === 'opening' || kind === 'announce' ? 0.55 : 0.75;
  // The phones screaming: the music all but stops.
  if (kind === 'opening' && t >= OPENING_AT.phones - 0.5) base = 0.22;
  // The parking is played almost without music, so the starter and the breathing carry it.
  if (kind === 'escape' && t < ESCAPE_AT.catch) base = 0.25;
  const busy = CINE_CUES[kind].some((c) => t >= c.at - 0.3 && t < c.at + c.len);
  return busy ? Math.min(base, 0.4) : base;
}

/** The background beds for this moment of the scene. */
export function cineBed(kind: CineName, t: number): AmbienceMix {
  switch (kind) {
    case 'prologue': {
      // Docks at night by the sea, a quiet street, a grey morning, a station by day, the harbour at
      // the Gateway, the blackout.
      const shot = SHOTS.filter((s) => t >= s).length - 1;
      return [{ sea: 0.5, wind: 0.3 }, { wind: 0.2 }, { wind: 0.25 }, { wind: 0.2 }, { sea: 0.45, wind: 0.3 }, { wind: 0.35, rain: 0.4 * Math.min(1, Math.max(0, (t - RAIN_AT) / 4)) }][Math.max(0, shot)]!;
    }
    case 'opening':
      return { rain: 0.4, wind: 0.2, city: 0.6 };
    case 'announce':
      return { rain: 0.35, wind: 0.15, city: 0.45 };
    case 'escape':
      // Under the slab the rain is a hush behind the wall; outside it is all round.
      return t < ESCAPE_AT.street ? { rain: 0.08, wind: 0.12 } : { rain: 0.5, wind: 0.15, city: 0.5 };
    case 'arrival':
    case 'gates':
      return { wind: 0.4, camp: 0.5 };
    case 'epilogue':
      return { wind: 1 };
    case 'wolf':
      return { wind: 0.3 };
    case 'dam':
      // The river fills everything, but for the old man's door high above it and the quiet afternoon.
      return t < DAM_AT.open ? { wind: 0.5, sea: 0.25 } : t < DAM_AT.door ? { sea: 1, wind: 0.3 } : t < DAM_AT.after ? { sea: 0.6, wind: 0.3 } : { sea: 0.3, hills: 0.6, wind: 0.2 };
    case 'lamp':
      // Close under her side the sea is all there is; in the dark it is only the wind.
      return t < LAMP_AT.hull ? { sea: 0.7, wind: 0.5 } : t < LAMP_AT.cover ? { sea: 1, wind: 0.4 } : t < LAMP_AT.lit ? { sea: 0.6, wind: 0.7 } : { sea: 0.7, wind: 0.3 };
    case 'rope':
      // After it has gone there is only the wind.
      return { wind: t < ROPE_AT.part ? 0.6 : t < ROPE_AT.rail ? 0.35 : 0.8, hills: t < ROPE_AT.rail ? 0.2 : 0.6 };
    case 'tower':
      return t < TOWER_AT.ride ? { wind: 0.5, hills: 0.5 } : { wind: 0.9, camp: 0.3 };
    default:
      return { rain: 0.5, wind: 0.2 };
  }
}

/** Revs for a car seen in a cut scene going at `speed` m/s: idle when parked, a steady cruise. */
export function cineRevs(speed: number): number {
  return Math.min(0.7, 0.15 + Math.abs(speed) / 22);
}
