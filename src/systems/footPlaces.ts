import type { Rng } from '../core/rng';
import type { FootLevel, Shelf } from './foot';
import type { Opening } from './footTasks';

/**
 * Floors of the places met further into the story: a tunnel (a road one with the wrecks still in
 * it, or a railway one with the night train standing in it), a house that can be boarded up, and a
 * small hospital. In metres, x across and y forward from the way in, like the rest of foot.ts.
 *
 * What stands in them, on from the list in foot.ts:
 * 39 hospital bed, 40 ward screen, 41 steel cupboard, 42 long desk, 43 side of a coach, 44 end of a
 * coach, 45 bench seat, 46 locomotive, 47 rock fall, 48 fan fallen from the roof, 49 grain sacks,
 * 50 string cot, 51 wooden cupboard, 52 piano, 53 sofa, 54 stone weights, 55 haystack, 56 well,
 * 57 bullock cart, 58 stretcher on wheels, 59 newborn's cot, 60 wooden post, 61 waiting chairs,
 * 62 house wall, 63 hospital wall, 64 tunnel wall, 65 the white lorry, 66 the watchers' table,
 * 67 hoist of a flood gate, 68 lamp post on the dam, 69 gate house, 70 pallets of cement.
 */
export const LOW_PLACE_KINDS: readonly number[] = [39, 42, 45, 48, 49, 50, 52, 53, 54, 56, 57, 58, 59, 61, 66, 70];
/** The ones the camera must not stand in. */
export const TALL_PLACE_KINDS: readonly number[] = [40, 41, 43, 44, 46, 47, 51, 55, 62, 63, 64, 65, 67, 69];

/** Half the thickness of a wall. */
const T = 0.15;

/** The house: where its walls run, and its doorways, which the family can nail shut. */
export const HOUSE = { x0: 6, x1: 20, y0: 8, y1: 21.5 } as const;
export const HOUSE_OPENINGS: readonly Opening[] = [
  { x: 13, y: 8, hw: 0.95, hh: T },
  { x: 6, y: 12.6, hw: T, hh: 0.9 },
  { x: 20, y: 11.4, hw: T, hh: 0.9 },
  { x: 20, y: 18, hw: T, hh: 0.9 },
  { x: 10.4, y: 21.5, hw: 0.9, hh: T },
];

/** The coaches of the night train: from and to along the tunnel, and the train's two sides. */
export const TRAIN = { x0: 4.5, x1: 8.9, loco: [5.2, 16.2], coaches: [[17.6, 31.6], [32.8, 46.8], [48, 60.6]] } as const;
/** A coach's doorways: how far in from its ends they start, and how wide they are. */
export const COACH_DOOR = { in: 1.1, wide: 1.8 } as const;

/** The control room off the road tunnel: from its door's side to its far side. */
export const CONTROL = { w: 4.4, y0: 43, y1: 50, door: [45.6, 47.4] } as const;

/** The hospital's walls across: the hall, the ward, the stores either side of the passage, the newborns. */
export const WARD = { hall: 8, ward: 22.5, back: 30.5, door: 1.4, pass: 2.5, side: [25.2, 27] } as const;

/**
 * The top of the dam: a roadway from one side of the gorge to the other. How far along it the three
 * flood gates are, the open bridge over them, the siren, and the gate house at the far end.
 */
export const DAM = { width: 10, depth: 96, gates: [64, 48, 32], bay: 11, bridge: [25, 71], siren: [8.3, 79], house: { x: 3, y: 91.4, hw: 2.5, hh: 2.1 } } as const;

/** Lays out one of these places. False when the level is not one of them. */
export function buildPlace(L: FootLevel, out: Shelf[], rng: Rng, taken: (x: number, y: number, rad: number) => boolean): boolean {
  const { width: W, depth: D } = L;
  const add = (kind: number, x: number, y: number, hw: number, hh: number, is?: 'taxi'): void => void out.push({ x, y, hw, hh, kind, ...(is ? { is } : {}) });
  /** A wall from (x0, y0) to (x1, y1), along one axis. */
  const wall = (kind: number, x0: number, y0: number, x1: number, y1: number): void => {
    if (Math.abs(x1 - x0) + Math.abs(y1 - y0) < 0.05) return;
    add(kind, (x0 + x1) / 2, (y0 + y1) / 2, Math.max(T, Math.abs(x1 - x0) / 2), Math.max(T, Math.abs(y1 - y0) / 2));
  };
  if (L.layout === 'tunnel') {
    if (L.look === 'rail') railTunnel(W, D, add);
    else roadTunnel(W, D, add, wall, rng, taken);
  } else if (L.layout === 'house') house(L, add, wall);
  else if (L.layout === 'ward') ward(W, D, add, wall, rng);
  else if (L.layout === 'dam') dam(add);
  else return false;
  if (L.mirror) for (const s of out) s.x = W - s.x;
  return true;
}

type Add = (kind: number, x: number, y: number, hw: number, hh: number, is?: 'taxi') => void;
type Wall = (kind: number, x0: number, y0: number, x1: number, y1: number) => void;

/** Two lanes of stopped traffic with a way through between them, a bus, a lorry, a fan down, the control room halfway along. */
function roadTunnel(W: number, D: number, add: Add, wall: Wall, r: Rng, taken: (x: number, y: number, rad: number) => boolean): void {
  // The control room, set into the side.
  const c = CONTROL;
  wall(64, 0, c.y0, c.w, c.y0);
  wall(64, 0, c.y1, c.w, c.y1);
  wall(64, c.w, c.y0, c.w, c.door[0]);
  wall(64, c.w, c.door[1], c.w, c.y1);
  add(42, 0.55, 46.4, 0.5, 1.7);
  add(41, 3.2, c.y1 - 0.5, 0.8, 0.3);
  // What does not change: the bus, the lorry, the fan.
  add(31, W - 3, 21.5, 1.3, 5.2);
  add(10, 3.1, 30.5, 1.1, 3.2);
  add(48, W / 2 + 0.4, 27.4, 0.55, 1.6);
  add(10, W - 3.1, 47, 1.1, 3.2);
  // Cars nose to tail, each a little out of line.
  for (const [x, y] of [[3, 8.6], [W - 3, 9.6], [W / 2 - 0.2, 14.4], [3.1, 18.4], [W / 2 + 0.3, 36.4], [W - 3.1, 32.4], [W - 2.9, 38.4], [W / 2 + 0.4, 52.6], [3, 55.4], [W - 3, 54.6]] as const) {
    const px = x + r.range(-0.3, 0.3);
    const py = y + r.range(-0.4, 0.4);
    if (!taken(px, py, 1.4)) add(4, px, py, 0.85, 2);
  }
  // The far end has come down.
  add(47, W / 2, D - 1.3, W / 2, 1.3);
}

/** A platform either side of the night train: its engine at the front, then three coaches to walk through. */
function railTunnel(W: number, D: number, add: Add): void {
  const t = TRAIN;
  const mid = (t.x0 + t.x1) / 2;
  add(46, mid, (t.loco[0] + t.loco[1]) / 2, (t.x1 - t.x0) / 2 - 0.1, (t.loco[1] - t.loco[0]) / 2);
  for (const [y0, y1] of t.coaches) {
    const a = y0 + COACH_DOOR.in;
    const b = y1 - COACH_DOOR.in;
    // Each side in three stretches, with a doorway between.
    for (const x of [t.x0 + 0.08, t.x1 - 0.08]) {
      for (const [p, q] of [[y0, a], [a + COACH_DOOR.wide, b - COACH_DOOR.wide], [b, y1]] as const) add(43, x, (p + q) / 2, 0.08, (q - p) / 2);
    }
    // The ends, with the way through to the next coach in the middle.
    for (const y of [y0 + 0.08, y1 - 0.08]) for (const s of [-1, 1]) {
      const half = ((t.x1 - t.x0) / 2 - 0.62) / 2;
      add(44, mid + s * (0.62 + half), y, half, 0.08);
    }
    // Benches down both sides, with a gap to the doors.
    const [m0, m1] = [a + COACH_DOOR.wide + 0.35, b - COACH_DOOR.wide - 0.35];
    const half = (m1 - m0 - 0.5) / 4;
    for (const x of [t.x0 + 0.46, t.x1 - 0.46]) for (const s of [-1, 1]) add(45, x, (m0 + m1) / 2 + s * (half + 0.25), 0.3, half);
  }
  // Luggage barrows on the platforms, and where the roof came down behind the train.
  add(58, 1.1, 23, 0.4, 0.9);
  add(58, W - 1, 39, 0.4, 0.9);
  add(61, 0.45, 13, 0.35, 1.5);
  add(61, 0.45, 35, 0.35, 1.5);
  add(47, W / 2, D - 0.7, W / 2, 0.7);
}

/** One big room on posts with a door on every side, and the yard round it. */
function house(L: FootLevel, add: Add, wall: Wall): void {
  const h = HOUSE;
  const W = L.width;
  const D = L.depth;
  // Each side of the house in stretches between its doorways.
  const across = (y: number, gaps: readonly Opening[]): void => {
    let x = h.x0 - T;
    for (const g of [...gaps].sort((a, b) => a.x - b.x)) {
      wall(62, x, y, g.x - g.hw, y);
      x = g.x + g.hw;
    }
    wall(62, x, y, h.x1 + T, y);
  };
  const along = (x: number, gaps: readonly Opening[]): void => {
    let y = h.y0;
    for (const g of [...gaps].sort((a, b) => a.y - b.y)) {
      wall(62, x, y, x, g.y - g.hh);
      y = g.y + g.hh;
    }
    wall(62, x, y, x, h.y1);
  };
  const at = (f: (o: Opening) => boolean): Opening[] => HOUSE_OPENINGS.filter(f);
  across(h.y0, at((o) => o.y === h.y0));
  across(h.y1, at((o) => o.y === h.y1));
  along(h.x0, at((o) => o.x === h.x0));
  along(h.x1, at((o) => o.x === h.x1));
  for (const x of [10.4, 15.6]) for (const y of [12.2, 17.3]) add(60, x, y, 0.16, 0.16);
  // What is in it.
  if (L.look === 'hall') {
    // A wrestling hall: stone weights along the walls, the master's cot, a cupboard of trophies.
    add(54, 8, 20.6, 1.2, 0.35);
    add(54, 17.4, 8.75, 1.3, 0.35);
    add(50, 18.8, 14.7, 0.55, 0.95);
    add(51, 15, 21, 0.9, 0.3);
    add(61, 6.6, 17.6, 0.35, 1.5);
  } else if (L.look === 'villa') {
    // An old house on the coast: a piano, cane sofas, a carved cupboard.
    add(52, 8.4, 9.1, 0.9, 0.55);
    add(53, 13, 14.7, 1.05, 0.45);
    add(53, 18.9, 14.7, 0.45, 1);
    add(51, 15.6, 21, 1, 0.3);
    add(18, 8.6, 17.4, 0.8, 0.55);
  } else if (L.look === 'wada') {
    // A soldier's: a made bed, a cupboard with the photographs on it, a table, the year's grain.
    add(49, 7.1, 20, 0.7, 1);
    add(50, 18.7, 14.7, 0.55, 0.95);
    add(51, 15.4, 21, 0.9, 0.3);
    add(18, 8.4, 15.2, 0.8, 0.55);
    add(61, 6.6, 10.6, 0.35, 1.1);
  } else {
    // A farmer's: grain sacks, string cots, a cupboard.
    add(49, 7.1, 9.4, 0.8, 0.8);
    add(49, 7.1, 20, 0.7, 1);
    add(50, 18.7, 14.7, 0.55, 0.95);
    add(50, 13, 14.7, 0.95, 0.5);
    add(51, 15.4, 21, 0.9, 0.3);
  }
  // The yard: hay or a boat of a cart, the well, a tree.
  add(L.look === 'villa' ? 33 : 55, 2.6, 25.6, 1.3, 1.2);
  add(56, W - 2.8, 5.4, 0.85, 0.85);
  add(L.look === 'villa' ? 25 : 57, W - 2.7, 25, 0.95, 1.9);
  add(28, 3.2, D - 11.5, 0.25, 0.25);
  add(28, W - 2.4, 14.6, 0.25, 0.25);
}

/** A small government hospital: the hall, one long ward, stores and the plant room off a passage, and the newborns at the back. */
function ward(W: number, D: number, add: Add, wall: Wall, r: Rng): void {
  const m = W / 2;
  const w = WARD;
  const p = w.pass;
  // The hall: the desk facing the door, chairs along the walls.
  add(42, m, 4.9, 2.1, 0.5);
  add(61, 0.55, 4, 0.35, 1.5);
  add(61, W - 0.55, 4, 0.35, 1.5);
  add(41, W - 2.4, w.hall - 0.45, 0.8, 0.3);
  for (const y of [w.hall, w.ward]) {
    wall(63, 0, y, m - w.door, y);
    wall(63, m + w.door, y, W, y);
  }
  // The ward: beds with their heads to the walls, a few screens still drawn, the nurses' desk.
  for (let i = 0; i < 5; i++) {
    const y = 10 + i * 2.6;
    for (const s of [-1, 1]) {
      const x = s < 0 ? 1.25 : W - 1.25;
      add(39, x, y, 1.05, 0.48);
      if (i < 4 && r.chance(0.45)) add(40, s < 0 ? 1.3 : W - 1.3, y + 1.3, 1, 0.06);
    }
  }
  add(42, m, 15.4, 1.2, 0.5);
  add(58, m - 4.2, 12.4, 0.4, 0.95);
  add(58, m + 4, 18.6, 0.4, 0.95);
  // Stores on the left, the plant room on the right, each with a doorway on the passage.
  for (const s of [-1, 1]) {
    const x = m + s * p;
    wall(63, x, w.ward, x, w.side[0]);
    wall(63, x, w.side[1], x, w.back);
  }
  wall(63, 0, w.back, m - w.door, w.back);
  wall(63, m + w.door, w.back, W, w.back);
  add(41, 0.45, 25.4, 0.3, 1.4);
  add(41, 4.2, w.back - 0.5, 1.2, 0.3);
  add(41, 3.4, w.ward + 0.5, 0.9, 0.3);
  add(11, W - 2.2, w.back - 1.5, 1.2, 0.8);
  // The newborns: small cots in a row under the lamps.
  for (const x of [3.4, 6.4, W - 6.4, W - 3.4]) add(59, x, 34.4, 0.45, 0.32);
  add(42, m, D - 0.8, 1.6, 0.45);
}

/** The road along the top of the dam: the hoists of the gates on one side, what the builders and the first night left on the other. */
function dam(add: Add): void {
  const d = DAM;
  for (const y of d.gates) add(67, d.width - 0.75, y + 1.7, 0.6, 0.95);
  for (let i = 0; i < 6; i++) add(68, i % 2 ? d.width - 0.3 : 0.3, 8 + i * 16, 0.12, 0.12);
  add(69, d.house.x, d.house.y, d.house.hw, d.house.hh);
  // A lorry that got half way over, the works jeep, a taxi nose to the wall, and a check point nobody relieved.
  add(10, 2.2, 41.5, 1.1, 3.2);
  add(4, 7.4, 22.6, 0.85, 2);
  add(4, 2.5, 57.2, 0.85, 2, 'taxi');
  add(6, 2.6, 15.2, 1.5, 0.35);
  add(6, 7.2, 16.4, 1.5, 0.35);
  add(70, 1.3, 71.6, 0.8, 0.8);
  add(70, 1.2, 33, 0.7, 0.9);
}
