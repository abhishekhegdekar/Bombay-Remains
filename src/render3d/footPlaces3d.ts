import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { FootLayout, FootLevel } from '../systems/foot';
import { COACH_DOOR, CONTROL, HOUSE, HOUSE_OPENINGS, TRAIN, WARD } from '../systems/footPlaces';
import { gable } from './checkpoints';
import { DAM_PLACE } from './damTop';
import type { Marks } from './footCamp';
import { against, coverWall, paintedWall, type Annex } from './footExits';
import { doubleDoor, garland, type PropKit } from './footProps';
import { GeoBuilder } from './geo';
import { pick, placePaint } from './placeProps';
import { deliveryVan } from './props';
import { noticeBoard, pot } from './society';
import { Surf } from './surfaces';

/**
 * Floors, walls, lamps and roofs of the tunnel, the house and the hospital (systems/footPlaces.ts
 * has their plans, placeProps.ts what stands in them). All in scene space: x from the middle of the
 * level, the level running from z 0 to z -depth.
 */
export interface PlaceKit extends PropKit {
  marks: Marks;
  /** A sheet of ground w x d with the colours mottled over it, its middle at (x, z). */
  sheet(w: number, d: number, palette: string[], worn: string | null, x: number, z: number, y?: number): void;
  /** The family's SUV. */
  park(x: number, z: number, ry: number): void;
}

/** A lamp: x, metres into the level, its colour and how strong. */
export type Lamp = [number, number, string, number];

export interface Place {
  indoor: boolean;
  air: string;
  fog: [near: number, far: number];
  /** Open to a wide country of its own, by daylight too: `fog` is the air of that. */
  wide?: boolean;
  /** How high the lamps hang, and the ceiling over them. */
  lampY: number;
  top: number;
  lamps(l: FootLevel): Lamp[];
  /** Floor, walls and what lies outside the door; gives the ground beyond it that the camera may use. */
  ground(k: PlaceKit, W: number, D: number): Annex | null;
  /** The roof, for the view over Raj's shoulder only. */
  lid(k: PlaceKit, W: number, D: number): void;
}

const flip = (l: FootLevel): number => (l.mirror ? -1 : 1);
const SODIUM = '#ffb066';

/** Half a barrel over the way: from wall to wall, `rise` high in the middle, seen from below. */
export function vault(b: GeoBuilder, W: number, spring: number, rise: number, z0: number, z1: number, cols: readonly string[], bays: number, sides = 10): void {
  const at = (i: number): [number, number] => {
    const a = Math.PI * (1 - i / sides);
    return [Math.cos(a) * (W / 2), spring + Math.sin(a) * rise];
  };
  const d = (z1 - z0) / bays;
  for (let q = 0; q < bays; q++) {
    const pos: number[] = [];
    const [za, zb] = [z0 + q * d, z0 + (q + 1) * d];
    for (let i = 0; i < sides; i++) {
      const [x0, y0] = at(i);
      const [x1, y1] = at(i + 1);
      // Wound so that it is seen from inside.
      pos.push(x0, y0, za, x1, y1, za, x1, y1, zb, x0, y0, za, x1, y1, zb, x0, y0, zb);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(g, cols[q % cols.length]!, 0, 0, 0);
  }
}

/** Dark hills behind the road outside, unlit, or they would be as black as the sky. */
function hills(k: PlaceKit, z: number, seed: number, col = '#161c26'): void {
  const rng = new Rng(seed);
  for (let i = 0; i < 9; i++) {
    const w = rng.range(12, 22);
    k.glow.add(new THREE.ConeGeometry(w, rng.range(7, 13), 5), col, -44 + i * 11, rng.range(-1, 1.5), z + rng.range(0, 8), 0, rng.range(0, 1), 0);
  }
}

/** Rock and scrub either side of a tunnel's mouth, and the road or the line running out of it. */
function mouth(k: PlaceKit, W: number, rail: boolean): Annex {
  const { b } = k;
  const rng = new Rng(W * 11 + (rail ? 3 : 0));
  b.surface = rail ? Surf.Rock : Surf.Asphalt;
  b.box(W + 34, 0.05, 15, 0, -0.045, 7.4, rail ? '#4c4842' : '#35363b');
  b.surface = Surf.Rock;
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const r = rng.range(1.5, 2.7);
    b.rock(r, s * (W / 2 + 1.4 + (i % 3) * 2.1 + rng.range(0, 0.8)), rng.range(0.1, 0.8) + (i % 3) * 0.7, 0.4 + Math.floor(i / 3) * 1.5 - (i % 3) * 0.8, pick(rng, ['#4d4a44', '#5a564d', '#443f3a']), 0.9, rng.int(0, 999), rng.range(0, 6));
  }
  b.surface = Surf.Leaf;
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1;
    b.puff(rng.range(0.4, 0.8), s * (W / 2 + rng.range(1, 6)), rng.range(0.3, 2.6), rng.range(1.2, 4.6), pick(rng, ['#2f4a2a', '#3a5630', '#2a4226']), 0.85, rng.int(0, 900));
  }
  b.surface = Surf.Generic;
  hills(k, 26, 7);
  return { x0: -W / 2 - 0.6, x1: W / 2 + 0.6, z0: 0.2, z1: 13, door: [-W / 2 + 0.3, W / 2 - 0.3] };
}

/** A lamp on a tunnel's wall: a caged batten, lit or dead. */
function wallLamp(b: GeoBuilder, g: GeoBuilder, x: number, z: number, side: number, on: boolean, col = '#ffd9a0'): void {
  b.surface = Surf.None;
  b.rbox(0.16, 0.18, 1.3, x, 3.12, z, '#4a4f52', 0.03, 1);
  b.box(0.12, 0.03, 0.05, x - side * 0.02, 3.0, z - 0.4, '#2a2d30');
  (on ? g : b).box(0.05, 0.1, 1.14, x - side * 0.085, 3.1, z, on ? col : '#6f7470');
  for (let i = -2; i <= 2; i++) b.box(0.016, 0.16, 0.016, x - side * 0.12, 3.1, z + i * 0.26, '#2a2d30');
  b.surface = Surf.Generic;
}

/** The tunnel's side walls: glazed tiles to shoulder height, a painted band, bare lining over it with damp running down. */
function lining(k: PlaceKit, W: number, D: number, tiled: boolean): void {
  const { b } = k;
  const rng = new Rng(W * 3 + D);
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 0.2);
    b.surface = tiled ? Surf.Tile : Surf.Concrete;
    for (let y = 0; y < D; y += 4) b.box(0.4, 2.1, 4, x, 1.05, -(y + 2), tiled ? ['#8f8d7c', '#88866f', '#858474'][(y / 4) % 3]! : ['#6a6862', '#63615b', '#706d66'][(y / 4) % 3]!);
    b.surface = Surf.Concrete;
    b.box(0.4, 1.2, D, x, 2.7, -D / 2, '#67655f');
    b.surface = Surf.None;
    b.box(0.424, 0.16, D, x, 2.1, -D / 2, tiled ? '#2f6a58' : '#b88a26');
    b.box(0.424, 0.14, D, x, 0.07, -D / 2, '#4a4843');
    // Cables on their brackets, sagging where they have come loose.
    for (const [y, r, c] of [[2.5, 0.035, '#1f2224'], [2.62, 0.026, '#7a2f26'], [2.72, 0.03, '#26292c']] as const) b.box(r * 2, r * 2, D, s * (W / 2 - 0.09), y, -D / 2, c);
    for (let y = 2; y < D; y += 4) b.box(0.18, 0.05, 0.06, s * (W / 2 - 0.08), 2.44, -y, '#5a6064');
    // Damp and soot, darker where the joints are.
    b.surface = Surf.Concrete;
    for (let i = 0; i < D / 5; i++) {
      const h = rng.range(0.7, 2.1);
      b.box(0.012, h, rng.range(0.25, 0.8), s * (W / 2 - 0.004), 3.2 - h / 2 - 0.05, -rng.range(1, D - 1), pick(rng, ['#4a4d46', '#545046', '#3f4240']));
    }
  }
  b.surface = Surf.Concrete;
  b.box(W + 0.8, 3.3, 0.4, 0, 1.65, -D - 0.2, '#4a4843');
  b.surface = Surf.Generic;
}

/** A green board with a running figure and how far it is to the way out. */
function wayOut(k: PlaceKit, x: number, z: number, side: number, metres: number): void {
  k.b.box(0.07, 0.42, 1.1, x, 1.78, z, '#22262c');
  k.sign({ title: `${metres} m`, bg: '#0f6a3c', fg: '#dff5e6', w: 1, h: 0.34, x: x - side * 0.042, y: 1.78, z, ry: -side * Math.PI / 2 });
}

/** An orange cabinet with the emergency telephone in it. */
function sosBox(k: PlaceKit, x: number, z: number, side: number, on: boolean): void {
  const { b, glow } = k;
  b.surface = Surf.None;
  b.rbox(0.24, 0.9, 0.62, x, 1.35, z, '#c8641e', 0.03, 1);
  b.box(0.02, 0.6, 0.46, x - side * 0.125, 1.28, z, '#1f2326');
  b.rbox(0.07, 0.3, 0.1, x - side * 0.16, 1.3, z + 0.08, '#d8d2bf', 0.02, 1);
  (on ? glow : b).rbox(0.12, 0.12, 0.12, x, 1.88, z, on ? '#ff8a3a' : '#7a3a1a', 0.03, 1);
  k.sign({ title: 'SOS', bg: '#f2ecdc', fg: '#c8281f', w: 0.42, h: 0.16, x: x - side * 0.127, y: 1.7, z, ry: -side * Math.PI / 2 });
  b.surface = Surf.Generic;
}

/** The road tunnel: two lanes and a kerb each side, the control room halfway along. */
function roadTunnel(k: PlaceKit, W: number, D: number): Annex {
  const { b, glow: g, level: l } = k;
  const m = flip(l);
  const name = l.mirror ? 'KAMSHET TUNNEL' : 'IGATPURI TUNNEL';
  b.surface = Surf.Asphalt;
  k.sheet(W, D, ['#3b3c3f', '#424346', '#494a4c'], null, 0, -D / 2);
  b.surface = Surf.Concrete;
  for (const s of [-1, 1]) {
    b.box(0.8, 0.012, D, s * (W / 2 - 0.4), 0.004, -D / 2, '#6d6b64');
    // The kerb, painted black and yellow.
    b.surface = Surf.None;
    for (let y = 0; y < D; y += 2) b.box(0.13, 0.03, 1, s * (W / 2 - 0.84), 0.012, -(y + 0.5), '#b98f24');
    for (let y = 1; y < D; y += 2) b.box(0.13, 0.03, 1, s * (W / 2 - 0.84), 0.012, -(y + 0.5), '#26282a');
    b.surface = Surf.Concrete;
  }
  b.surface = Surf.None;
  for (const s of [-1, 1]) b.box(0.1, 0.008, D, s * 0.12, 0.006, -D / 2, '#c9a63a');
  for (const s of [-1, 1]) for (let y = 2; y < D - 3; y += 6) b.box(0.12, 0.008, 2.6, s * (W / 4 + 0.6), 0.006, -(y + 1.3), '#b9b5a6');
  lining(k, W, D, true);
  // Lamps down both sides, most of them dead.
  const lit = lampsOfRoad(l);
  for (let y = 4; y < D - 2; y += 4) for (const s of [-1, 1]) wallLamp(b, g, s * (W / 2 - 0.12), -y, s, lit.some((q) => Math.sign(q[0]) === s && Math.abs(q[1] - y) < 2.1));
  for (let i = 0; i < 4; i++) wayOut(k, m * (W / 2 - 0.02), -10 - i * 14, m, 100 + i * 150);
  sosBox(k, m * (W / 2 - 0.12), -13, m, true);
  sosBox(k, m * (W / 2 - 0.12), -41.6, m, false);
  // The hose cabinets.
  b.surface = Surf.None;
  for (const y of [17, 45]) {
    b.rbox(0.2, 0.86, 0.8, m * (W / 2 - 0.1), 1.25, -y, '#8f2a22', 0.02, 1);
    b.add(new THREE.TorusGeometry(0.24, 0.05, 8, 18), '#c9bd98', m * (W / 2 - 0.21), 1.28, -y, 0, Math.PI / 2, 0);
  }
  // What somebody chalked on the tiles for whoever came after.
  k.sign({ title: 'WALK SOFTLY', sub: 'they are only asleep', bg: '#8f8d7c', fg: '#26282a', w: 2.2, h: 0.66, x: -m * (W / 2 - 0.012), y: 1.45, z: -13.6, ry: m * Math.PI / 2 });
  controlRoom(k, W, m);
  // Water standing where the drains have blocked, oil under the wrecks, tyre marks from the last hard stop.
  const rng = new Rng(D);
  for (let i = 0; i < 9; i++) {
    const [x, y] = [rng.range(-W / 2 + 1, W / 2 - 1), rng.range(3, D - 4)];
    const r = rng.range(0.6, 1.5);
    k.marks.stains.push({ x, z: -y, rx: r, rz: r * rng.range(0.6, 1.4), ry: i, col: i % 3 ? '#1c1f24' : '#17150f', a: i % 3 ? 0.8 : 0.6, water: i % 3 > 0 });
  }
  for (const [x, y, len] of [[-1.7, 11, 6], [1.9, 33, 7], [-1.5, 49, 5]] as const) for (const s of [-0.7, 0.7]) k.marks.trails.push({ pts: [[m * x + s, -y], [m * x + s + 0.25, -y - len * 0.5], [m * x + s + 0.9, -y - len]], w: 0.24, col: '#141414', a: 0.55 });
  const a = mouth(k, W, false);
  // Outside: the lane lines run on, and the board before the mouth.
  b.surface = Surf.None;
  for (const s of [-1, 1]) b.box(0.1, 0.008, 14, s * 0.12, -0.016, 7, '#c9a63a');
  for (const e of [-0.9, 0.9]) b.cylinder(0.06, 3, m * (W / 2 + 0.4) + e, 1.5, 3.4, '#8f969a', 9);
  b.box(2.5, 1.1, 0.06, m * (W / 2 + 0.4), 2.5, 3.44, '#1f5a3c');
  b.surface = Surf.Generic;
  k.sign({ title: name, sub: 'Switch on headlights', bg: '#1f7a4f', fg: '#f4f8f2', w: 2.4, h: 1, x: m * (W / 2 + 0.4), y: 2.5, z: 3.48 });
  k.park(m * -2.4, 4.6, 0);
  return a;
}

/** The control room: a lit window on the road, lino, the map of the tunnel on the wall, a kettle. */
function controlRoom(k: PlaceKit, W: number, m: number): void {
  const { b, glow: g } = k;
  const c = CONTROL;
  const X = (x: number): number => m * (x - W / 2);
  b.surface = Surf.Tile;
  b.box(c.w, 0.014, c.y1 - c.y0, X(c.w / 2), 0.008, -(c.y0 + c.y1) / 2, '#8d8a78');
  b.surface = Surf.None;
  // The door's frame, and the lintel over it.
  const [d0, d1] = c.door;
  for (const y of [d0, d1]) b.box(0.36, 2.2, 0.09, X(c.w), 1.1, -y, '#4f5a5e');
  b.box(0.34, 0.4, d1 - d0, X(c.w), 2.4, -(d0 + d1) / 2, '#85857f');
  b.box(0.36, 0.09, d1 - d0 + 0.18, X(c.w), 2.2, -(d0 + d1) / 2, '#4f5a5e');
  // The window beside it, wired glass, dim light behind.
  b.box(0.33, 0.95, 1.5, X(c.w), 1.62, -48.7, '#3a4448');
  g.box(0.335, 0.8, 1.36, X(c.w), 1.62, -48.7, '#6f7a66');
  for (let i = -2; i <= 2; i++) b.box(0.35, 0.8, 0.03, X(c.w), 1.62, -48.7 + i * 0.3, '#3a4448');
  k.sign({ title: 'CONTROL ROOM', sub: 'Staff only', bg: '#1f3f7a', fg: '#f2ecdc', w: 1.7, h: 0.4, x: X(c.w) + m * 0.19, y: 2.42, z: -(d0 + d1) / 2, ry: m * Math.PI / 2 });
  // The plan of the tunnel, with a lamp for each stretch: most of them red.
  against({ b, glow: g, sign: k.sign }, X(2.2), -c.y0 - 0.17, Math.PI, (q) => {
    q.b.rbox(2.6, 0.9, 0.05, 0, 1.6, 0, '#26302f', 0.01, 1);
    q.b.box(2.3, 0.05, 0.02, 0, 1.6, 0.03, '#8fa39a');
    for (let i = 0; i < 9; i++) q.glow.box(0.08, 0.08, 0.02, -1 + i * 0.25, 1.6, 0.04, i < 5 ? '#d8402c' : i === 5 ? '#e8a030' : '#3a4a44');
    q.sign({ title: 'VENTILATION', bg: '#26302f', fg: '#c9d4cc', w: 1.2, h: 0.16, x: -0.5, y: 1.93, z: 0.03 });
  });
  b.surface = Surf.Generic;
}

function lampsOfRoad(l: FootLevel): Lamp[] {
  const m = flip(l);
  const s = l.width / 2 - 0.9;
  return [[-m * s, 8, SODIUM, 15], [m * s, 24, SODIUM, 15], [-m * s, 36, SODIUM, 13], [m * (2.2 - l.width / 2), 46.6, '#e8f0ff', 8], [m * s, 56, SODIUM, 13], [m * 2.4, -4.4, '#ffd9a0', 20]];
}

/** The night train standing in a single bore, a walkway either side of it at the height of its floor. */
function railTunnel(k: PlaceKit, W: number, D: number): Annex {
  const { b, glow: g, level: l } = k;
  const m = flip(l);
  const t = TRAIN;
  const X = (x: number): number => m * (x - W / 2);
  const mid = X((t.x0 + t.x1) / 2);
  const wide = t.x1 - t.x0;
  b.surface = Surf.Concrete;
  for (const [x0, x1] of [[0, t.x0], [t.x1, W]] as const) k.sheet(x1 - x0, D, ['#57554f', '#605e57', '#69665e'], null, X((x0 + x1) / 2), -D / 2);
  // The edges, with a yellow line to keep behind.
  for (const [x, s] of [[t.x0, -1], [t.x1, 1]] as const) {
    b.surface = Surf.Concrete;
    b.box(0.3, 0.02, D, X(x + s * 0.18), 0.006, -D / 2, '#8a877c');
    b.surface = Surf.None;
    b.box(0.1, 0.02, D, X(x + s * 0.5), 0.004, -D / 2, '#c9a63a');
  }
  // Before the engine: sleepers laid across level with the walkway, the rails flush in them.
  b.surface = Surf.Wood;
  for (let y = 0.2; y < t.loco[0]; y += 0.34) b.box(wide, 0.05, 0.3, mid, -0.028, -y, Math.round(y * 3) % 2 ? '#5a4636' : '#4e3d2f');
  b.surface = Surf.Metal;
  for (const s of [-1, 1]) b.box(0.08, 0.02, t.loco[0], mid + s * 0.84, 0.004, -t.loco[0] / 2, '#8f979c');
  // The coaches' floors, and the plates between them.
  const gaps: Array<[number, number]> = [[t.loco[1], t.coaches[0]![0]], ...t.coaches.map((c, i): [number, number] => [c[1], t.coaches[i + 1]?.[0] ?? D])];
  for (const [y0, y1] of gaps) {
    b.surface = Surf.Metal;
    b.box(wide, 0.05, y1 - y0, mid, -0.03, -(y0 + y1) / 2, '#4a4e50');
    for (let y = y0 + 0.15; y < y1; y += 0.24) b.box(wide - 0.3, 0.012, 0.03, mid, 0, -y, '#6a6f72');
  }
  for (const [y0, y1] of t.coaches) {
    b.surface = Surf.Tile;
    b.box(wide - 0.1, 0.05, y1 - y0, mid, -0.018, -(y0 + y1) / 2, '#4d5450');
    b.surface = Surf.None;
    b.box(1.2, 0.012, y1 - y0 - 0.4, mid, 0.01, -(y0 + y1) / 2, '#5f6761');
    // Footplates at the doors, grab rails, the folding leaf standing open.
    for (const y of [y0 + COACH_DOOR.in + COACH_DOOR.wide / 2, y1 - COACH_DOOR.in - COACH_DOOR.wide / 2]) for (const x of [t.x0 + 0.08, t.x1 - 0.08]) {
      b.surface = Surf.Metal;
      b.box(0.3, 0.02, COACH_DOOR.wide, X(x), 0.012, -y, '#7a8084');
      b.surface = Surf.None;
      for (const e of [-1, 1]) b.cylinder(0.02, 1.5, X(x) + Math.sign(X(x) - mid) * 0.12, 1.2, -y + e * (COACH_DOOR.wide / 2 + 0.06), '#c9b04a', 8);
      b.box(0.16, 0.14, COACH_DOOR.wide, X(x), 2.28, -y, '#2c4f7c');
    }
  }
  const board = { title: 'KONKAN NIGHT MAIL', sub: 'Mumbai - Ratnagiri - Madgaon', bg: '#e0c23a', fg: '#1c1c1e', w: 1.9, h: 0.3 };
  for (const [y0, y1] of t.coaches) for (const x of [t.x0, t.x1]) {
    const s = Math.sign(X(x) - mid);
    k.sign({ ...board, x: X(x) + s * 0.012, y: 2.1, z: -(y0 + y1) / 2, ry: s * Math.PI / 2 });
  }
  lining(k, W, D, false);
  const lit = lampsOfRail(l);
  for (let y = 5; y < D - 2; y += 5) for (const s of [-1, 1]) wallLamp(b, g, s * (W / 2 - 0.12), -y, s, lit.some((q) => Math.sign(q[0]) === s && Math.abs(q[1] - y) < 2.6));
  // Refuges cut into the wall for the men who walk the line, painted white and numbered.
  for (let i = 0; i < 4; i++) {
    const [s, y] = [i % 2 ? 1 : -1, 11 + i * 13];
    b.surface = Surf.Plaster;
    b.box(0.03, 1.9, 1.3, s * (W / 2 - 0.005), 0.95, -y, '#a9a698');
    b.box(0.034, 1.7, 1.06, s * (W / 2 - 0.006), 0.85, -y, '#1e2021');
    k.sign({ title: `R ${i + 7}`, bg: '#a9a698', fg: '#26282a', w: 0.5, h: 0.16, x: s * (W / 2 - 0.024), y: 1.8, z: -y, ry: -s * Math.PI / 2 });
  }
  b.surface = Surf.Generic;
  const rng = new Rng(D + 5);
  for (let i = 0; i < 8; i++) {
    const s = i % 2 ? 1 : -1;
    const r = rng.range(0.5, 1.1);
    k.marks.stains.push({ x: s * (W / 2 - rng.range(1, 2.6)), z: -rng.range(6, D - 4), rx: r, rz: r * 1.5, ry: i, col: '#1c1f24', a: 0.78, water: true });
  }
  k.sign({ title: 'DO NOT KNOCK', sub: 'they answer', bg: '#63615b', fg: '#d8d2bf', w: 1.9, h: 0.6, x: m * (W / 2 - 0.012), y: 1.4, z: -20.6, ry: -m * Math.PI / 2 });
  // The bedrolls and tiffins people sat on when the lights went.
  b.surface = Surf.Fabric;
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1;
    b.rbox(0.8, 0.04, 1.6, s * (W / 2 - 1.1 - (i % 3) * 0.2), 0.02, -(8 + i * 5.7), ['#6a3a3a', '#3f5a6a', '#6a6238'][i % 3]!, 0.015, 1, 0, (i % 4 - 1.5) * 0.12, 0);
  }
  b.surface = Surf.Generic;
  const a = mouth(k, W, true);
  // The line runs on out into the cutting; the road ends beside it.
  b.surface = Surf.Wood;
  for (let z = 0.4; z < 14; z += 0.62) b.box(2.7, 0.08, 0.24, mid, -0.01, z, '#5a4636');
  b.surface = Surf.Metal;
  for (const s of [-1, 1]) b.box(0.08, 0.12, 14, mid + s * 0.84, 0.07, 7.2, '#8f979c');
  b.surface = Surf.None;
  b.cylinder(0.07, 4, X(1.2), 2, 1.9, '#8f969a', 9);
  b.rbox(0.34, 0.8, 0.2, X(1.2), 3.6, 1.95, '#1c1e20', 0.04, 1);
  g.add(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14), '#ff3a2a', X(1.2), 3.8, 2.06, Math.PI / 2, 0, 0);
  b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14), '#23402c', X(1.2), 3.42, 2.06, Math.PI / 2, 0, 0);
  b.surface = Surf.Generic;
  k.sign({ title: 'KARBUDE TUNNEL', sub: '6.5 km', bg: '#e0c23a', fg: '#1c1c1e', w: 2, h: 0.62, x: X(W - 1.6), y: 2.3, z: 0.26 });
  b.box(2.1, 0.72, 0.06, X(W - 1.6), 2.3, 0.21, '#26282a');
  for (const e of [-0.8, 0.8]) b.cylinder(0.04, 2.3, X(W - 1.6) + e, 1.15, 0.2, '#6a7074', 8);
  k.park(X(W - 2.2), 5.6, 0);
  return a;
}

function lampsOfRail(l: FootLevel): Lamp[] {
  const m = flip(l);
  const s = l.width / 2 - 0.8;
  const mid = m * ((TRAIN.x0 + TRAIN.x1) / 2 - l.width / 2);
  return [[m * s, 10, SODIUM, 13], [-m * s, 24, SODIUM, 13], [mid, 24.6, '#ffe2b0', 7], [m * s, 40, SODIUM, 13], [-m * s, 55, SODIUM, 13], [mid, -3.6, '#ffd9a0', 20]];
}

const TUNNEL: Place = {
  indoor: true,
  air: '#0c0e12',
  fog: [16, 40],
  lampY: 3.05,
  top: 3.3,
  lamps: (l) => (l.look === 'rail' ? lampsOfRail(l) : lampsOfRoad(l)),
  ground: (k, W, D) => (k.level.look === 'rail' ? railTunnel(k, W, D) : roadTunnel(k, W, D)),
  lid(k, W, D) {
    const { b, glow: g, level: l } = k;
    const rail = l.look === 'rail';
    const m = flip(l);
    b.surface = Surf.Concrete;
    const rise = rail ? 3 : 3.2;
    vault(b, W + 0.02, 3.28, rise, -D, 0, ['#5f5d57', '#585650', '#65635c'], Math.round(D / 4));
    // A ring at every joint.
    b.surface = Surf.None;
    for (let y = 4; y < D; y += 4) for (let i = 0; i < 10; i++) {
      const a = (Math.PI * (i + 0.5)) / 10;
      b.box(((W / 2) * Math.PI) / 10, 0.06, 0.1, Math.cos(a) * (W / 2 - 0.05), 3.28 + Math.sin(a) * (rise - 0.05), -y, '#46443f', 0, 0, Math.atan2(Math.cos(a) * rise, -Math.sin(a) * (W / 2)) + Math.PI);
    }
    // Where it has come down, the fall fills the bore to the crown.
    const rng = new Rng(D + 31);
    b.surface = Surf.Rock;
    for (let i = 0; i < 26; i++) {
      const a = Math.PI * rng.range(0.04, 0.96);
      const t = Math.sqrt(rng.next());
      const q = rng.range(0.8, 1.35);
      b.rock(q, Math.cos(a) * t * (W / 2 - 0.4), 3 + Math.sin(a) * t * (rise - 0.3), -D + rng.range(0.1, 1), pick(rng, ['#4c4842', '#57524a', '#625c52']), 0.9, rng.int(0, 999), rng.range(0, 6));
    }
    // The portal, from outside: dressed stone round the arch.
    b.surface = Surf.Rock;
    for (let i = 0; i < 13; i++) {
      const a = (Math.PI * (i + 0.5)) / 13;
      b.rbox(0.62, 1.7, 0.7, Math.cos(a) * (W / 2 + 0.25), 3.28 + Math.sin(a) * (rise + 0.25), 0.05, i % 2 ? '#77736a' : '#6c685f', 0.04, 1, 0, 0, a);
    }
    for (const s of [-1, 1]) b.box(6, 7.4, 0.5, s * (W / 2 + 3.1), 3.7, -0.12, '#5f5b53');
    for (let i = 0; i < 9; i++) {
      const x = -W / 2 + ((i + 0.5) * W) / 9;
      const y = 3.28 + rise * Math.sqrt(Math.max(0, 1 - (x / (W / 2)) ** 2));
      b.box(W / 9 + 0.02, 7.4 - y + 0.2, 0.44, x, (7.4 + y) / 2, -0.12, '#5f5b53');
    }
    b.box(W + 13, 0.3, 0.8, 0, 7.5, -0.05, '#77736a');
    b.surface = Surf.Generic;
    if (rail) {
      // The wire over the line, the coaches' roofs, and the engine's arms folded down on its back.
      const t = TRAIN;
      const mid = m * ((t.x0 + t.x1) / 2 - W / 2);
      b.box(0.03, 0.03, D, mid, 5.2, -D / 2, '#8a5a36');
      b.surface = Surf.None;
      for (const [y0, y1] of t.coaches) {
        const shell = new GeoBuilder();
        shell.surface = Surf.None;
        vault(shell, t.x1 - t.x0 - 0.02, 2.35, 0.55, -y1, -y0, ['#a9a58f'], 1, 8);
        const inside = shell.build();
        b.addBuilt(inside, new THREE.Matrix4().makeTranslation(mid, 0, 0));
        inside.dispose();
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * (i + 0.5)) / 8;
          b.box(((t.x1 - t.x0) / 2) * 0.4, 0.05, y1 - y0, mid + Math.cos(a) * ((t.x1 - t.x0) / 2 - 0.02), 2.42 + Math.sin(a) * 0.55, -(y0 + y1) / 2, '#5f666a', 0, 0, Math.atan2(Math.cos(a) * 0.55, -Math.sin(a) * ((t.x1 - t.x0) / 2)) + Math.PI);
        }
        for (let y = y0 + 2; y < y1 - 1; y += 2.6) {
          // Caged fans and the night lamps, one in three still blue.
          b.add(new THREE.TorusGeometry(0.2, 0.014, 6, 18), '#8f979c', mid - 0.7, 2.6, -y, Math.PI / 2, 0, 0);
          b.cylinder(0.05, 0.12, mid - 0.7, 2.68, -y, '#5a6064', 8);
          const on = Math.round(y) % 3 === 0;
          (on ? g : b).rbox(0.16, 0.05, 0.34, mid + 0.4, 2.76, -y - 1, on ? '#7fa8d8' : '#6f7470', 0.02, 1);
        }
      }
      for (const z of [-8, -13]) for (const s of [-1, 1]) b.tube([[mid + s * 0.5, 2.85, z], [mid + s * 0.3, 3.05, z - 0.9], [mid + s * 0.6, 3.15, z - 1.6]], 0.03, '#8f979c', 0, 6);
      return;
    }
    // Jet fans in pairs under the crown, the ones over the wreck gone, and the signals over the lanes.
    for (const y of [12, 40, 54]) for (const s of [-1, 1]) {
      b.surface = Surf.Metal;
      b.add(new THREE.CylinderGeometry(0.5, 0.5, 2.6, 18, 1, true), '#8f979c', s * 1.3, 5.3, -y, Math.PI / 2, 0, 0);
      b.surface = Surf.None;
      for (const e of [-1.28, 1.28]) {
        b.add(new THREE.TorusGeometry(0.49, 0.04, 8, 20), '#6a7074', s * 1.3, 5.3, -y + e);
        b.add(new THREE.CircleGeometry(0.47, 18), '#15181a', s * 1.3, 5.3, -y + e * 0.86, e > 0 ? 0 : Math.PI, 0, 0);
        b.box(0.08, 0.7, 0.08, s * 1.3, 6.0, -y + e * 0.6, '#6a7074');
      }
    }
    for (const y of [6, 34]) for (const s of [-1, 1]) {
      b.rbox(0.9, 0.9, 0.16, s * W * 0.24, 4.75, -y, '#1c1f22', 0.04, 1);
      b.box(0.06, 0.9, 0.06, s * W * 0.24, 5.5, -y, '#4a4f52');
      for (const r of [-1, 1]) g.box(0.76, 0.1, 0.02, s * W * 0.24, 4.75, -y + 0.09, s === m ? '#e0402c' : '#5a201a', 0, 0, (r * Math.PI) / 4);
    }
    // The control room's own ceiling.
    const c = CONTROL;
    g.box(c.w, 0.05, c.y1 - c.y0, m * (c.w / 2 - W / 2), 2.66, -(c.y0 + c.y1) / 2, '#2a2c2c');
    b.box(1.2, 0.05, 0.14, m * (c.w / 2 - W / 2), 2.6, -46.6, '#cfd2d6');
    g.box(1.1, 0.03, 0.06, m * (c.w / 2 - W / 2), 2.56, -46.6, '#f4f8ff');
  },
};

const RED_EARTH = ['#6f3f2a', '#7a4630', '#854e36'];

/** The yard and the house in the middle of it. */
function houseGround(k: PlaceKit, W: number, D: number): Annex | null {
  const { b, glow: g, level: l } = k;
  const h = HOUSE;
  const m = flip(l);
  const X = (x: number): number => m * (x - W / 2);
  const look = l.look ?? 'farm';
  const paint = placePaint(l);
  const cx = X((h.x0 + h.x1) / 2);
  const cz = -(h.y0 + h.y1) / 2;
  const [w, d] = [h.x1 - h.x0, h.y1 - h.y0];
  b.surface = Surf.Sand;
  k.sheet(W, D, look === 'villa' ? ['#6f5a44', '#79634a', '#64523f'] : ['#5c4c38', '#66553f', '#705e47'], look === 'hall' ? '#7a5a44' : '#7a6850', 0, -D / 2);
  b.surface = Surf.Grass;
  b.box(W + 60, 0.02, D + 60, 0, -0.07, -D / 2, '#3a4630');
  // The road at the front.
  b.surface = Surf.Asphalt;
  b.box(W + 60, 0.03, 5.6, 0, -0.03, 2.8, '#313236');
  b.surface = Surf.None;
  for (let x = -W / 2 - 24; x < W / 2 + 24; x += 6) b.box(3, 0.01, 0.14, x, -0.008, 2.9, '#c9c5b8');
  // The plinth, and the floor laid on it.
  b.surface = Surf.Rock;
  b.box(w + 1.3, 0.05, d + 1.3, cx, -0.019, cz, '#5f5a50');
  b.surface = look === 'villa' ? Surf.Tile : look === 'hall' ? Surf.Concrete : Surf.Sand;
  const cols = look === 'villa' ? ['#7a3a2c', '#8f8670'] : look === 'hall' ? ['#8d7c62', '#867558'] : ['#6f5c42', '#695640'];
  for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) b.box(w / 14, 0.05, d / 14, X(h.x0 + ((i + 0.5) * w) / 14), 0, -(h.y0 + ((j + 0.5) * d) / 14), cols[(i + j) % 2]!);
  if (look === 'hall') {
    // The pit: soft red earth, raked, a marigold garland round its edge.
    b.surface = Surf.Sand;
    k.sheet(4.6, 4.4, RED_EARTH, null, 0, -14.75, 0.036);
    b.surface = Surf.Wood;
    for (const s of [-1, 1]) {
      b.box(4.8, 0.05, 0.1, 0, 0.025, -14.75 + s * 2.25, '#6a4028');
      b.box(0.1, 0.05, 4.4, s * 2.35, 0.024, -14.75, '#6a4028');
    }
  } else if (look === 'farm' || look === 'wada') {
    // White patterns drawn on the floor by the door.
    b.surface = Surf.None;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.box(0.5, 0.006, 0.03, Math.cos(a) * 0.35, 0.03, -9.6 + Math.sin(a) * 0.35, '#d8d2bf', 0, -a, 0);
      b.cylinder(0.035, 0.007, Math.cos(a) * 0.68, 0.03, -9.6 + Math.sin(a) * 0.68, i % 2 ? '#b8423a' : '#d8a530', 8);
    }
  } else {
    b.surface = Surf.Fabric;
    b.rbox(3.4, 0.014, 2.2, 0, 0.032, -13, '#7a2f34', 0.005, 1);
    b.box(3.1, 0.006, 1.9, 0, 0.041, -13, '#9c5a3a');
    b.box(2.6, 0.006, 1.4, 0, 0.045, -13, '#7a2f34');
  }
  // Each doorway: posts, the wall carried over it.
  for (const o of HOUSE_OPENINGS) {
    const x = X(o.x);
    const z = -o.y;
    const across = o.hw > o.hh;
    const half = across ? o.hw : o.hh;
    b.surface = Surf.Wood;
    for (const s of [-1, 1]) b.box(across ? 0.1 : 0.38, 2.2, across ? 0.38 : 0.1, x + (across ? s * half : 0), 1.1, z + (across ? 0 : s * half), '#4a2f1e');
    b.box(across ? half * 2 + 0.2 : 0.4, 0.12, across ? 0.4 : half * 2 + 0.2, x, 2.24, z, '#4a2f1e');
    b.surface = Surf.Generic;
    b.box(across ? half * 2 : 0.3, 0.32, across ? 0.3 : half * 2, x, 2.44, z, paint.wall);
  }
  // Small shuttered windows, high up.
  b.surface = Surf.Wood;
  for (const [x, y, ax] of [[8.9, h.y0, 1], [17.1, h.y0, 1], [13.6, h.y1, 1], [18, h.y1, 1], [h.x0, 17.4, 0], [h.x1, 14.7, 0]] as const) {
    b.box(ax ? 1.0 : 0.35, 0.8, ax ? 0.35 : 1.0, X(x), 1.72, -y, '#4a2f1e');
    for (const s of [-1, 1]) b.box(ax ? 0.42 : 0.37, 0.7, ax ? 0.37 : 0.42, X(x) + (ax ? s * 0.23 : 0), 1.72, -y + (ax ? 0 : s * 0.23), look === 'villa' ? '#3f6a5a' : '#6a4a30');
  }
  // The step and what stands at the front door.
  b.surface = Surf.Rock;
  b.box(2.6, 0.06, 0.7, X(13), 0.01, -h.y0 + 0.62, '#77726a');
  b.surface = Surf.None;
  if (look === 'farm' || look === 'wada') {
    // The basil in its painted stand, and the family's name.
    b.rbox(0.62, 0.8, 0.62, X(10.6), 0.4, -6.3, '#b8623a', 0.04, 1);
    b.rbox(0.74, 0.1, 0.74, X(10.6), 0.84, -6.3, '#d8d2bf', 0.03, 1);
    b.surface = Surf.Leaf;
    b.puff(0.28, X(10.6), 1.14, -6.3, '#3f6a34', 1, 4);
    if (look === 'farm') k.sign({ title: 'PATIL', bg: '#7a4c30', fg: '#f2ecdc', w: 0.8, h: 0.2, x: X(14.6), y: 1.95, z: -h.y0 + 0.17 });
    else k.sign({ title: 'RATHOD', sub: 'Subedar, retired', bg: '#39452c', fg: '#f2ecdc', w: 1.3, h: 0.36, x: X(14.9), y: 1.9, z: -h.y0 + 0.17 });
  } else if (look === 'hall') {
    k.sign({ title: 'JAI BAJRANG TALIM', sub: 'Kolhapur, since 1921', bg: '#8f3f2a', fg: '#ffe9a0', w: 3.4, h: 0.62, x: X(13), y: 2.86, z: -h.y0 + 0.2 });
    b.box(3.5, 0.72, 0.06, X(13), 2.86, -h.y0 + 0.16, '#4a2f1e');
  } else {
    // A veranda's worth of pots, and the cross every old house on this coast has before it.
    for (const x of [10.6, 11.3, 14.8, 15.5]) pot(b, new Rng(x * 10), X(x), 0, -7.2, true);
    b.surface = Surf.Plaster;
    for (const [i, s] of [1.1, 0.84, 0.6].entries()) b.rbox(s, 0.28, s, X(6.4), 0.14 + i * 0.28, -4.6, '#d8d2c0', 0.03, 1);
    b.rbox(0.18, 1.1, 0.16, X(6.4), 1.36, -4.6, '#e2dccb', 0.03, 1);
    b.rbox(0.66, 0.18, 0.16, X(6.4), 1.56, -4.6, '#e2dccb', 0.03, 1);
    g.ellipsoid(0.02, 0.045, 0.02, X(6.4) + 0.3, 0.98, -4.32, '#ffd070', 8);
    b.cylinder(0.035, 0.12, X(6.4) + 0.3, 0.88, -4.32, '#e8e0c8', 8);
  }
  garland(b, X(13) - 0.95, X(13) + 0.95, 2.18, -h.y0 + 0.24, 0.16);
  // Lanterns on the posts and over the door.
  for (const q of lampsOfHouse(l)) lantern(b, g, q[0], LANTERN_Y, -q[1]);
  yardFence(k, W, D, look, X);
  // Boards, a hammer and a tin on the floor; wheel ruts from the road to the shed.
  k.marks.trails.push({ pts: [[X(20.8), 0.5], [X(22.4), -8], [X(23), -16], [X(23.2), -23]], w: 0.5, col: '#33281d', a: 0.55 });
  k.marks.trails.push({ pts: [[X(13), 0], [X(13), -4], [X(13), -7.4]], w: 1.6, col: '#4e3f2f', a: 0.5 });
  k.marks.trails.push({ pts: [[X(10.4), -22], [X(9), -25], [X(5), -27]], w: 1.2, col: '#4e3f2f', a: 0.4 });
  k.park(X(5.4), 3, Math.PI / 2);
  return null;
}

const LANTERN_Y = 2.0;
function lampsOfHouse(l: FootLevel): Lamp[] {
  const m = flip(l);
  const X = (x: number): number => m * (x - l.width / 2);
  return [[X(10.85), 12.2, '#ffb860', 17], [X(15.15), 17.3, '#ffb860', 17], [X(15.7), 7.3, '#ffb860', 12]];
}

/** A storm lantern on its hook. */
export function lantern(b: GeoBuilder, g: GeoBuilder, x: number, y: number, z: number): void {
  b.surface = Surf.None;
  b.cylinder(0.09, 0.09, x, y - 0.2, z, '#5f2a22', 14, 0.075);
  b.cylinder(0.075, 0.05, x, y + 0.08, z, '#5f2a22', 14, 0.03);
  for (const s of [-1, 1]) b.tube([[x + s * 0.08, y - 0.18, z], [x + s * 0.12, y - 0.04, z], [x + s * 0.06, y + 0.1, z]], 0.008, '#3a3d40', 0.2, 5);
  g.lathe([[0.05, 0], [0.07, 0.08], [0.045, 0.2]], x, y - 0.15, z, '#ffd890', 1, 12);
  b.tube([[x - 0.06, y + 0.1, z], [x, y + 0.2, z], [x + 0.06, y + 0.1, z]], 0.007, '#3a3d40', 0.3, 5);
  b.surface = Surf.Generic;
}

/** Round the yard: split bamboo, a low brick wall or laterite with whitewashed posts, down in places. */
function yardFence(k: PlaceKit, W: number, D: number, look: string, X: (x: number) => number): void {
  const { b } = k;
  const rng = new Rng(D * 3 + W);
  const run = (x0: number, z0: number, x1: number, z1: number): void => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(len / 1.9);
    const ry = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
      const down = rng.chance(0.24);
      if (look === 'farm') {
        b.surface = Surf.Wood;
        b.cylinder(0.04, 1.25, x0 + ((x1 - x0) * i) / n, 0.6, z0 + ((z1 - z0) * i) / n, '#7a5f3a', 7);
        if (down) {
          for (let q = 0; q < 6; q++) b.box(0.05, 0.03, rng.range(0.9, 1.15), x + (q - 2.5) * 0.29, 0.03 + (q % 2) * 0.012, z + 0.35, q % 2 ? '#94794a' : '#7f6538', 0, ry + rng.range(-0.25, 0.25), 0);
          continue;
        }
        for (const y of [0.4, 0.95]) b.box(len / n, 0.045, 0.045, x, y, z, '#8a7040', 0, ry, 0);
        for (let q = 0; q < 6; q++) {
          const u = ((q + 0.5) / 6 - 0.5) * (len / n);
          b.box(0.05, rng.range(0.95, 1.2), 0.03, x + Math.cos(ry) * u, 0.56, z - Math.sin(ry) * u, q % 2 ? '#94794a' : '#84693c', 0, ry, rng.range(-0.05, 0.05));
        }
      } else {
        const brick = look === 'hall';
        b.surface = brick ? Surf.Brick : Surf.Rock;
        b.box(len / n + 0.01, down ? 0.35 : 0.85, 0.24, x, down ? 0.17 : 0.42, z, brick ? '#7f4a38' : '#8a4f38', 0, ry, 0);
        if (down) {
          for (let q = 0; q < 5; q++) b.rbox(0.24, 0.13, 0.14, x + rng.range(-0.8, 0.8), 0.06, z + rng.range(-0.7, 0.7), brick ? '#8a5240' : '#8a4f38', 0.015, 1, 0, rng.range(0, 3), 0);
          continue;
        }
        b.surface = Surf.Plaster;
        b.box(len / n + 0.02, 0.08, 0.32, x, 0.89, z, brick ? '#8f8a7c' : '#d0cab8', 0, ry, 0);
        if (i % 3 === 0) b.rbox(0.36, 1.15, 0.36, x0 + ((x1 - x0) * i) / n, 0.57, z0 + ((z1 - z0) * i) / n, brick ? '#8f8a7c' : '#d0cab8', 0.03, 1);
      }
    }
  };
  for (const s of [-1, 1]) run(s * (W / 2 + 0.1), -0.4, s * (W / 2 + 0.1), -D);
  run(-W / 2, -D - 0.1, W / 2, -D - 0.1);
  const g0 = X(10.6);
  const g1 = X(15.4);
  run(-W / 2, -0.3, Math.min(g0, g1), -0.3);
  run(Math.max(g0, g1), -0.3, W / 2, -0.3);
  b.surface = Surf.Generic;
}

const HOUSE_PLACE: Place = {
  indoor: false,
  air: '#131927',
  fog: [20, 46],
  lampY: LANTERN_Y,
  top: 2.62,
  lamps: lampsOfHouse,
  ground: houseGround,
  lid(k, W) {
    const { b, level: l } = k;
    const h = HOUSE;
    const look = l.look ?? 'farm';
    const cx = flip(l) * ((h.x0 + h.x1) / 2 - W / 2);
    const cz = -(h.y0 + h.y1) / 2;
    const half = (h.y1 - h.y0) / 2;
    const w = h.x1 - h.x0;
    const rise = 2.5;
    const pitch = Math.atan2(rise, half);
    const over = 0.85;
    const run = (half + over) / Math.cos(pitch);
    const wood = look === 'villa' ? '#3f2a1e' : '#4a3422';
    const tile = look === 'villa' ? '#7f3f2c' : look === 'hall' ? '#75402e' : '#6d4433';
    for (const s of [-1, 1]) {
      // The slope's middle, and along it.
      const at = (t: number, lift: number): [number, number] => [2.62 + rise - t * run * Math.sin(pitch) + lift * Math.cos(pitch), cz + s * (t * run * Math.cos(pitch) + lift * Math.sin(pitch))];
      const [y, z] = at(0.5, 0.06);
      b.surface = Surf.None;
      b.box(w + 1.5, 0.07, run, cx, y, z, tile, s * pitch, 0, 0);
      for (let i = 1; i < 16; i++) {
        const [ty, tz] = at(i / 16, 0.115);
        b.box(w + 1.5, 0.05, 0.12, cx, ty, tz, i % 2 ? '#8a4c38' : tile, s * pitch, 0, 0);
      }
      b.surface = Surf.Wood;
      const [uy, uz] = at(0.5, 0);
      b.box(w + 1.3, 0.03, run - 0.1, cx, uy, uz, wood, s * pitch, 0, 0);
      for (let i = 0; i <= 14; i++) {
        const [ry, rz] = at(0.5, -0.07);
        b.box(0.08, 0.11, run - 0.12, cx - w / 2 - 0.4 + (i * (w + 0.8)) / 14, ry, rz, '#5a4028', s * pitch, 0, 0);
      }
    }
    b.surface = Surf.None;
    b.add(new THREE.CylinderGeometry(0.14, 0.14, w + 1.5, 10), '#8a4c38', cx, 2.62 + rise + 0.08, cz, 0, 0, Math.PI / 2);
    // The beams from post to post, and the gables.
    b.surface = Surf.Wood;
    for (const y of [12.2, 17.3]) b.box(w, 0.2, 0.18, cx, 2.72, -y, '#5a4028');
    for (const x of [10.4, 15.6]) b.box(0.16, 0.18, h.y1 - h.y0, flip(l) * (x - W / 2), 2.9, cz, '#54391f');
    b.surface = Surf.Generic;
    for (const x of [h.x0, h.x1]) gable(b, half * 2 + 0.3, rise, 0.3, flip(l) * (x - W / 2), 2.62, cz, placePaint(l).wall, Math.PI / 2);
  },
};

const TUBE = '#dfe6ff';
function lampsOfWard(l: FootLevel): Lamp[] {
  const m = flip(l);
  return [[0, 4.4, TUBE, 11], [m * 4.6, 12, TUBE, 11], [-m * 4.6, 18.4, TUBE, 11], [0, 26.6, '#ff5a3a', 8], [0, 34, '#ffcf9a', 15], [m * 1.6, -2.4, '#ffd9a0', 34]];
}

/** The hospital: a hall, the ward, a passage between the stores and the plant room, the newborns' room, and the porch. */
function wardGround(k: PlaceKit, W: number, D: number): Annex {
  const { b, glow: g, level: l } = k;
  const m = flip(l);
  const w = WARD;
  const paint = placePaint(l);
  // Terrazzo, with bare concrete in the plant room and the stores.
  for (let i = 0; i < W / 2; i++) for (let j = 0; j < D / 2; j++) {
    const [x, y] = [-W / 2 + i * 2 + 1, j * 2 + 1];
    const store = y > w.ward && y < w.back && Math.abs(x) > w.pass;
    b.surface = store ? Surf.Concrete : Surf.Tile;
    b.box(2, 0.05, 2, x, -0.025, -y, store ? '#63625c' : (i + j) % 2 ? '#98988a' : '#8d8d80');
  }
  // Lines on the floor to follow: green to the ward, yellow on to the newborns, red to the plant room.
  b.surface = Surf.None;
  b.box(0.12, 0.008, w.back - 1, -0.3, 0.006, -(w.back + 1) / 2, '#c9a63a');
  b.box(0.12, 0.008, w.hall + 4, 0, 0.006, -(w.hall + 6) / 2, '#3f7a62');
  b.box(0.12, 0.008, w.side[0] + 0.8, 0.3, 0.006, -(w.side[0] + 1.8) / 2, '#a83a2e');
  b.box(w.pass + 1.6, 0.008, 0.12, m * (w.pass / 2 + 0.9), 0.0065, -(w.side[0] + 0.9), '#a83a2e');
  // Outside walls, and the low front one with the doors in it.
  for (const s of [-1, 1]) paintedWall(b, paint, 0.4, 3.2, D + 0.3, s * (W / 2 + 0.2), -D / 2 - 0.15);
  paintedWall(b, paint, W + 0.8, 3.22, 0.3, 0, -D - 0.15);
  for (const s of [-1, 1]) paintedWall(b, paint, W / 2 - 2, 1, 0.3, s * (W / 4 + 1), 0.15);
  // Over each doorway: the lintel and what is through it.
  b.surface = Surf.Generic;
  const over = (x: number, y: number, half: number, title: string, sub?: string): void => {
    b.box(half * 2, 0.42, 0.3, x, 2.41, -y, paint.wall);
    k.sign({ title, sub, bg: '#2f5a50', fg: '#f2ecdc', w: Math.min(2.3, half * 1.7), h: 0.34, x, y: 2.42, z: -y + 0.16 });
  };
  over(0, w.hall, w.door, l.mirror ? 'WARD 2' : 'WARD 1', 'Silence, please');
  over(0, w.ward, w.door, 'STORES  OXYGEN  NEWBORNS');
  over(0, w.back, w.door, 'NEWBORNS', 'Wash your hands');
  doubleDoor(b, 0, -w.hall, w.door, '#7f8f84');
  doubleDoor(b, 0, -w.back, w.door, '#7f8f84');
  const mid = -(w.side[0] + w.side[1]) / 2;
  for (const s of [-1, 1]) {
    const x = s * w.pass;
    b.surface = Surf.Generic;
    b.box(0.3, 0.42, w.side[1] - w.side[0], x, 2.41, mid, paint.wall);
    b.surface = Surf.None;
    for (const y of w.side) b.box(0.36, 2.2, 0.08, x, 1.1, -y, '#4f5a5e');
    k.sign({ title: s === m ? 'OXYGEN PLANT' : 'STORES', bg: s === m ? '#a83a2e' : '#2f5a50', fg: '#f2ecdc', w: 1.4, h: 0.28, x: x - s * 0.16, y: 2.42, z: mid, ry: -s * Math.PI / 2 });
  }
  // Curtain rails over the beds, numbers on the wall, a cross vent high up.
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const z = -(10 + i * 2.6);
    k.sign({ title: String(i * 2 + (s > 0 ? 2 : 1)), bg: '#c3cbbd', fg: '#2f5a50', w: 0.26, h: 0.26, x: s * (W / 2 - 0.012), y: 1.9, z, ry: -s * Math.PI / 2 });
    b.rbox(0.09, 0.34, 0.24, s * (W / 2 - 0.05), 1.42, z - 0.5, '#d8dcd2', 0.02, 1);
    b.cylinder(0.02, 0.05, s * (W / 2 - 0.1), 1.3, z - 0.5, '#c8a02a', 8);
  }
  // Windows in the ward: night outside, bars, one pane out.
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const z = -(11.3 + i * 2.6);
    b.box(0.03, 0.95, 1.3, s * (W / 2 - 0.005), 2.42, z, '#dfe0d4');
    g.box(0.032, 0.8, 1.14, s * (W / 2 - 0.006), 2.42, z, '#1b2740');
    for (let q = -2; q <= 2; q++) b.box(0.05, 0.8, 0.02, s * (W / 2 - 0.012), 2.42, z + q * 0.22, '#8f988c');
  }
  // The hall: posters, the notice board, a dead water cooler, a wheelchair.
  noticeBoard(b, new Rng(61), W / 2 - 0.1, -6, -Math.PI / 2);
  k.sign({ title: 'EMERGENCY', sub: 'Open day and night', bg: '#a83a2e', fg: '#f2ecdc', w: 2, h: 0.5, x: -W / 2 + 0.012, y: 1.9, z: -4, ry: Math.PI / 2 });
  wheelchair(b, m * -4.4, -6.5, 0.7);
  pot(b, new Rng(5), -W / 2 + 0.7, 0, -1.1, true);
  pot(b, new Rng(6), W / 2 - 0.7, 0, -1.1, true);
  // The stores: racks up to the ceiling. The plant: black cylinders chained to the wall, pipes over them.
  for (let i = 0; i < 6; i++) {
    const x = m * (w.pass + 1 + i * 0.62);
    cylinderAt(b, x, -w.ward - 0.5, i % 4 !== 2);
  }
  b.surface = Surf.None;
  b.tube([[m * (w.pass + 0.8), 1.8, -w.ward - 0.24], [m * (W / 2 - 1), 1.8, -w.ward - 0.24], [m * (W / 2 - 0.2), 1.8, -w.ward - 0.9], [m * (W / 2 - 0.2), 1.8, -w.back + 0.4]], 0.035, '#c9ccd0', 0.05, 8);
  b.surface = Surf.None;
  b.rbox(0.9, 1.1, 0.2, m * (W / 2 - 0.12), 1.2, -26, '#4a6a78', 0.03, 1, 0, Math.PI / 2, 0);
  for (let i = 0; i < 3; i++) {
    b.add(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16), '#e8e4d8', m * (W / 2 - 0.24), 1.45, -25.72 - i * 0.28, 0, 0, Math.PI / 2);
    b.box(0.02, 0.08, 0.012, m * (W / 2 - 0.27), 1.47, -25.72 - i * 0.28, '#c8281f', 0.5 - i * 0.5, 0, 0);
  }
  // The newborns' room: someone once painted the wall for them.
  mural(k, W, D);
  // Paper everywhere, gloves, a dropped tray.
  const rng = new Rng(77);
  for (let i = 0; i < 34; i++) {
    const [x, y] = [rng.range(-W / 2 + 2.6, W / 2 - 2.6), rng.range(1, D - 2)];
    b.box(0.2, 0.004, 0.28, x, 0.006 + i * 0.0002, -y, pick(rng, ['#d8d4c4', '#c9c4b0', '#a9c4c0']), 0, rng.range(0, 3), 0);
  }
  for (let i = 0; i < 7; i++) k.marks.stains.push({ x: rng.range(-3, 3), z: -rng.range(3, D - 4), rx: rng.range(0.4, 0.9), rz: rng.range(0.5, 1.2), ry: i, col: i % 2 ? '#3a3f38' : '#4a2f26', a: 0.42 });
  k.marks.stains.push({ x: m * 5.6, z: -26.8, rx: 1.3, rz: 0.9, col: '#1c2024', a: 0.8, water: true });
  return porch(k, W, m);
}

/** An oxygen cylinder, black with a white shoulder. */
function cylinderAt(b: GeoBuilder, x: number, z: number, full: boolean): void {
  b.surface = Surf.None;
  b.lathe([[0.001, 0], [0.12, 0], [0.12, 1.15]], x, 0, z, '#24272a', 1, 14);
  b.lathe([[0.12, 1.15], [0.1, 1.27], [0.04, 1.34], [0.03, 1.4]], x, 0, z, full ? '#d8dcd6' : '#8a8f88', 1, 14);
  b.rbox(0.09, 0.07, 0.05, x, 1.43, z, '#b08a3a', 0.015, 1);
  b.surface = Surf.Generic;
}

function wheelchair(b: GeoBuilder, x: number, z: number, ry: number): void {
  const c = new GeoBuilder();
  c.surface = Surf.None;
  for (const s of [-1, 1]) {
    c.add(new THREE.TorusGeometry(0.3, 0.02, 8, 24), '#26292c', s * 0.3, 0.31, 0, 0, Math.PI / 2, 0);
    for (let i = 0; i < 4; i++) c.box(0.008, 0.58, 0.01, s * 0.3, 0.31, 0, '#aeb4b8', (i / 4) * Math.PI, 0, 0);
    c.add(new THREE.TorusGeometry(0.09, 0.018, 6, 14), '#26292c', s * 0.25, 0.1, 0.42, 0, Math.PI / 2, 0);
    c.tube([[s * 0.25, 0.1, 0.42], [s * 0.25, 0.45, 0.36], [s * 0.25, 0.48, -0.2], [s * 0.25, 0.98, -0.3], [s * 0.25, 0.98, -0.44]], 0.014, '#aeb4b8', 0.12, 6);
    c.box(0.05, 0.03, 0.34, s * 0.26, 0.68, 0.04, '#26292c');
  }
  c.box(0.46, 0.03, 0.42, 0, 0.48, 0.06, '#2f4a6a');
  c.box(0.46, 0.44, 0.03, 0, 0.74, -0.24, '#2f4a6a', -0.2, 0, 0);
  const g = c.build();
  b.addBuilt(g, new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z));
  g.dispose();
}

/** Hills, a sun, birds and flowers along the back wall of the newborns' room. */
function mural(k: PlaceKit, W: number, D: number): void {
  const { b } = k;
  const z = -D + 0.012;
  b.surface = Surf.None;
  b.box(W - 1, 1.5, 0.012, 0, 2.0, z, '#8fb4bc');
  for (let i = 0; i < 9; i++) {
    const x = -W / 2 + 1.7 + i * ((W - 3.4) / 8);
    b.add(new THREE.CylinderGeometry(1.5, 1.5, 0.012, 20, 1, false, -Math.PI / 2, Math.PI), i % 2 ? '#5f8f5a' : '#6fa066', x, 1.26, z + 0.008 + (i % 2) * 0.004, Math.PI / 2, 0, 0);
  }
  b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.012, 24), '#e8b84a', W / 2 - 3, 2.35, z + 0.01, Math.PI / 2, 0, 0);
  for (let i = 0; i < 10; i++) b.box(0.05, 0.2, 0.012, W / 2 - 3 + Math.sin(i * 0.628) * 0.5, 2.35 + Math.cos(i * 0.628) * 0.5, z + 0.01, '#e8b84a', 0, 0, -i * 0.628);
  for (let i = 0; i < 14; i++) {
    const x = -W / 2 + 1 + ((i * 1.57) % (W - 2));
    const y = 1.36 + (i % 3) * 0.12;
    const c = ['#d86a6a', '#e8d060', '#d88ab0', '#e8e4d8'][i % 4]!;
    for (let q = 0; q < 5; q++) b.add(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 10), c, x + Math.sin(q * 1.257) * 0.06, y + Math.cos(q * 1.257) * 0.06, z + 0.022, Math.PI / 2, 0, 0);
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 10), '#c98a2a', x, y, z + 0.026, Math.PI / 2, 0, 0);
  }
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(0.2, 0.03, 0.012, -W / 2 + 4 + i * 1.5 + s * 0.09, 2.45 + Math.sin(i * 2) * 0.16, z + 0.014, '#f0ece0', 0, 0, s * 0.45);
  b.surface = Surf.Generic;
}

/** Outside the doors: a ramp, the ambulance where it was left, the board on its posts. */
function porch(k: PlaceKit, W: number, m: number): Annex {
  const { b, glow: g } = k;
  const a: Annex = { x0: -W / 2 - 6, x1: W / 2 + 6, z0: 0.4, z1: 12.5, door: [-2, 2] };
  b.surface = Surf.Concrete;
  b.box(W + 1, 0.05, 2.2, 0, -0.03, 1.4, '#77746b');
  b.surface = Surf.Asphalt;
  b.box(W + 40, 0.04, 16, 0, -0.045, 10, '#33343a');
  b.surface = Surf.None;
  for (let x = -W; x < W; x += 5) b.box(2.4, 0.01, 0.14, x, -0.02, 11, '#c9c5b8');
  // A slab on two posts over the doors, its lamp still on.
  for (const s of [-1, 1]) b.cylinder(0.11, 2.9, s * 2.5, 1.45, 2.5, '#c3cbbd', 12);
  const van = new GeoBuilder();
  deliveryVan(van, '#d8dad2');
  for (const s of [-1, 1]) {
    van.surface = Surf.None;
    van.box(0.02, 0.5, 0.16, s * 0.93, 1.42, 1.5, '#2f7a4a');
    van.box(0.02, 0.16, 0.5, s * 0.93, 1.42, 1.5, '#2f7a4a');
  }
  const vg = van.build();
  b.addBuilt(vg, new THREE.Matrix4().makeRotationY(m * 0.5 + Math.PI).setPosition(m * 7.4, 0, 5));
  vg.dispose();
  g.rbox(0.5, 0.12, 0.2, m * 7.6, 2.36, 4.4, '#3a6aff', 0.04, 1, 0, m * 0.5, 0);
  for (const e of [-1.3, 1.3]) b.cylinder(0.06, 2.6, m * (W / 2 + 1) + e, 1.3, 2.6, '#8f969a', 9);
  b.box(3.2, 0.9, 0.07, m * (W / 2 + 1), 2.3, 2.62, '#26302f');
  k.sign({ title: 'CIVIL HOSPITAL', sub: 'Casualty  -  Maternity', bg: '#2f5a50', fg: '#f2ecdc', w: 3.1, h: 0.8, x: m * (W / 2 + 1), y: 2.3, z: 2.665 });
  hills(k, 24, 19);
  k.park(m * -5.2, 3.7, Math.PI / 2);
  b.surface = Surf.Generic;
  return a;
}

const WARD_PLACE: Place = {
  indoor: true,
  air: '#0e1214',
  fog: [18, 42],
  lampY: 3.5,
  top: 3.7,
  lamps: lampsOfWard,
  ground: wardGround,
  lid(k, W, D) {
    const { b, glow: g, level: l } = k;
    const paint = placePaint(l);
    const top = WARD_PLACE.top;
    // Unlit: the lamps hang just under it.
    g.box(W + 0.8, 0.06, D + 0.6, 0, top + 0.03, -D / 2, '#3a3d38');
    for (const s of [-1, 1]) coverWall(b, paint.wall, 0.4, D + 0.6, s * (W / 2 + 0.2), -D / 2, 3.2, top, 'foot');
    coverWall(b, paint.wall, W + 0.8, 0.3, 0, -D - 0.15, 3.22, top, 'foot');
    const w = WARD;
    for (const y of [w.hall, w.ward, w.back]) b.box(W, top - 2.6, 0.29, 0, (top + 2.6) / 2, -y, paint.wall);
    for (const s of [-1, 1]) b.box(0.29, top - 2.6, w.back - w.ward, s * w.pass, (top + 2.6) / 2, -(w.ward + w.back) / 2, paint.wall);
    // Beams, tubes at the lamps, long-stemmed fans over the beds.
    b.surface = Surf.None;
    for (let y = 9.6; y < 22; y += 4.2) b.box(W, 0.22, 0.24, 0, top - 0.1, -y, '#b4bcae');
    for (const [x, y, col, i] of lampsOfWard(l)) {
      if (y < 0 || i <= 0) continue;
      if (col === TUBE) {
        b.box(1.4, 0.06, 0.16, x, top - 0.1, -y, '#cfd2d6');
        g.box(1.3, 0.05, 0.06, x, top - 0.15, -y, '#f4f8ff');
      } else {
        b.rbox(0.36, 0.08, 0.36, x, top - 0.06, -y, '#cfd2d6', 0.03, 1);
        g.rbox(0.28, 0.06, 0.28, x, top - 0.12, -y, col === '#ff5a3a' ? '#ff5a3a' : '#ffe9c0', 0.03, 1);
      }
    }
    for (const y of [11.3, 16.5, 20]) for (const s of [-1, 1]) {
      b.cylinder(0.014, 0.5, s * 6.5, top - 0.25, -y, '#8a8f88', 6);
      b.lathe([[0.001, 0.07], [0.09, 0.03], [0.09, -0.04], [0.001, -0.07]].reverse() as Array<[number, number]>, s * 6.5, top - 0.55, -y, '#8a8f88', 1, 12);
      for (let q = 0; q < 3; q++) b.box(0.62, 0.012, 0.12, s * 6.5 + Math.cos(q * 2.094 + y) * 0.38, top - 0.55, -y + Math.sin(q * 2.094 + y) * 0.38, '#a8ada4', 0, -(q * 2.094 + y), 0.05);
    }
    // The front: steel windows over the low wall, the doors' head, the slab over the porch.
    for (const s of [-1, 1]) {
      const [x0, x1] = [2, W / 2];
      for (let i = 0; i <= 5; i++) b.box(0.07, top - 1, 0.1, s * (x0 + ((x1 - x0) * i) / 5), (top + 1) / 2, 0.15, '#5a6a64');
      b.box(x1 - x0, 0.07, 0.1, (s * (x0 + x1)) / 2, 2.5, 0.15, '#5a6a64');
      b.box(x1 - x0, top - 3.1, 0.28, (s * (x0 + x1)) / 2, (top + 3.1) / 2, 0.15, paint.wall);
    }
    b.box(4, top - 2.7, 0.3, 0, (top + 2.7) / 2, 0.15, paint.wall);
    for (const s of [-1, 1]) b.box(0.14, 2.7, 0.3, s * 2, 1.35, 0.15, '#4f5a5e');
    b.surface = Surf.Concrete;
    b.box(6.2, 0.2, 3, 0, 3, 1.7, '#8a8d84');
    g.box(0.9, 0.04, 0.2, flip(l) * 1.6, 2.88, 1.8, '#ffe2b0');
    b.surface = Surf.Generic;
    k.sign({ title: 'EXIT', bg: '#0f6a3c', fg: '#dff5e6', w: 1.1, h: 0.3, x: 0, y: 2.95, z: -0.02, ry: Math.PI });
  },
};

export const PLACES: Partial<Record<FootLayout, Place>> = { tunnel: TUNNEL, house: HOUSE_PLACE, ward: WARD_PLACE, dam: DAM_PLACE };
