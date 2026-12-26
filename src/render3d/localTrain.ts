import * as THREE from 'three';
import { Rng } from '../core/rng';
import { stillBody } from './crowdBody';
import type { GeoBuilder } from './geo';
import { drawOut } from './profile';
import { bayWall } from './masonry';
import { passerbyLook } from './props';
import type { Figure } from './rig';
import { Surf } from './surfaces';

/**
 * A Mumbai local at the platform: cream coaches with a violet band, open doorways with their poles,
 * barred windows, and people inside who hold on to what is there to hold.
 */

/** One coach, metres: how long it is, how wide, how far to the next, and where its doorways are from its middle. */
export const COACH = { len: 20.4, wide: 3.6, pitch: 21 } as const;
const DOORS = [-6, 6] as const;
const DOOR = 1.5;
const CREAM = '#d9d3c2';
const VIOLET = '#54407c';
const DARK = '#2c2836';
const STEEL = '#b4b8bc';
const [FLOOR, SILL, HEAD, EAVES] = [1.06, 2.06, 3.08, 4.1];
/** The rails under the ceiling, metres in from the platform side, and how high their handles hang. */
const RAILS = [0.52, 1.5, 2.6] as const;
const [HANDLE_Y, HANDLE_STEP] = [2.84, 0.62];
/** The poles just inside a doorway, on either side of it. */
const POLE = { in: 0.3, off: DOOR / 2 - 0.08 } as const;

type Hold = 'handle' | 'pole' | 'none';
export interface Passenger {
  geo: THREE.BufferGeometry;
  /** The same person for deeper in the coach and farther down the train: fewer corners. */
  far: THREE.BufferGeometry;
  holds: Hold;
  /** Where the hand is, from the feet, facing +z. */
  hand: readonly [x: number, z: number];
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** How many different people ride it. */
const RIDERS = 8;
/** Those made already, waiting for their train. */
let waiting: Passenger[] = [];

/** The people of a Mumbai local, each of them built once and stood in many places. The caller disposes of them. */
export function passengers(): Passenger[] {
  for (const _ of gather());
  const all = waiting;
  waiting = [];
  return all;
}

/** Makes them one at a time, a step each, for a film that comes soon. */
export function* gather(): Generator<void> {
  while (waiting.length < RIDERS) yield void waiting.push(passenger(waiting.length));
}

function passenger(i: number): Passenger {
  const holds: Hold = i % 4 === 3 ? 'none' : i % 4 === 1 ? 'pole' : 'handle';
  let hand: [number, number] = [0, 0];
  const look = passerbyLook(new Rng(8200 + i * 53), true);
  const hold = (f: Figure): void => {
    const side = i % 2 ? 'R' : 'L';
    const own = Math.sign((side === 'R' ? f.armR : f.armL).position.x);
    f.head.rotation.set(0.1, (i % 3) * 0.4 - 0.4, 0);
    if (holds === 'none') {
      // Both hands up at the straps of a bag, the way one stands in a full coach.
      for (const s of ['L', 'R'] as const) {
        const o = Math.sign((s === 'R' ? f.armR : f.armL).position.x);
        f.handOn(s, { at: V(o * 0.12, 1.24 * (look.height ?? 1), 0.17), fingers: V(-o * 0.75, 0.6, -0.1), palm: V(0, 0, -1), pole: V(o * 0.7, -1, 0) }, 1, [0.6, 0.85, 0.9]);
      }
      return;
    }
    f.torso.rotation.z = own * (holds === 'handle' ? -0.05 : 0.03);
    if (holds === 'handle') {
      hand = [own * 0.17, 0.24];
      // The palm comes over the handle from behind and the fingers close down round it.
      f.handOn(side, { at: V(hand[0], HANDLE_Y - FLOOR - 0.01, hand[1]), fingers: V(0, 0.55, 0.85), palm: V(0, -0.85, 0.5), pole: V(own * 0.9, -0.5, 0.5) }, 1, [0.6, 0.95, 1]);
    } else {
      hand = [own * 0.24, 0.34];
      f.handOn(side, { at: V(hand[0], 1.3, hand[1]), fingers: V(-own * 0.75, 0.05, 0.6), palm: V(-own * 0.5, 0, -0.8), pole: V(own * 0.9, -0.8, 0) }, 1, [0.6, 0.95, 1]);
    }
    const free = side === 'R' ? f.armL : f.armR;
    free.rotation.z = -own * 0.1;
    (side === 'R' ? f.foreL : f.foreR).rotation.x = -0.35;
  };
  const geo = stillBody(look, hold, 'few', 0.75);
  return { geo, far: stillBody(look, hold, 'box', 0.95), holds, hand };
}

/** The side at the platform, from its foot (skirt) to the roof, over the doorways and between them. */
function nearSide(b: GeoBuilder, x: number, z: number, close: boolean): void {
  const L = COACH.len;
  const [z0, z1] = [z - L / 2, z + L / 2];
  const ends = [-L / 2, DOORS[0] - DOOR / 2, DOORS[0] + DOOR / 2, DOORS[1] - DOOR / 2, DOORS[1] + DOOR / 2, L / 2];
  drawOut(b, [[x + 0.16, 0.42], [x + 0.05, 0.72], [x + 0.03, FLOOR - 0.06]], z0, z1, DARK);
  for (let i = 0; i < 6; i += 2) {
    const [a, c] = [z + ends[i]!, z + ends[i + 1]!];
    drawOut(b, [[x + 0.03, FLOOR - 0.06], [x, FLOOR + 0.05], [x, 1.56]], a, c, VIOLET);
    drawOut(b, [[x, 1.56], [x, SILL]], a, c, CREAM);
    // Pressed ribs, and the bright line between the colours.
    if (close) for (const y of [1.2, 1.32, 1.44]) b.box(0.02, 0.022, c - a, x - 0.004, y, (a + c) / 2, '#463468');
    b.box(0.016, 0.05, c - a, x - 0.003, 1.585, (a + c) / 2, '#e0a92c');
    // The windows: each cut through the wall, a steel frame round it, bars across, and some with the shutter part down.
    const bays = Math.max(1, Math.round((c - a) / 1.45));
    const w = (c - a) / bays;
    for (let k = 0; k < bays; k++) {
      const at = a + (k + 0.5) * w;
      b.add(bayWall(w, HEAD - SILL, { w: w - 0.3, sill: 0.05, spring: HEAD - SILL - 0.06, head: 'flat' }, 0.09), CREAM, x, SILL, at, 0, -Math.PI / 2, 0);
      for (const e of [-1, 1]) b.box(0.03, HEAD - SILL - 0.1, 0.035, x - 0.008, (SILL + HEAD) / 2, at + e * (w / 2 - 0.145), STEEL);
      for (const y of [SILL + 0.045, HEAD - 0.055]) b.box(0.03, 0.035, w - 0.27, x - 0.008, y, at, STEEL);
      for (const y of [2.26, 2.4, 2.54]) b.box(0.018, 0.018, w - 0.28, x + 0.04, y, at, '#6b6e74');
      if (!close) continue;
      const shut = (k * 7 + i * 3 + Math.round(z)) % 5 === 0 ? 0.42 : 0.12;
      for (let y = HEAD - 0.08; y > HEAD - 0.08 - shut; y -= 0.05) b.box(0.016, 0.042, w - 0.3, x + 0.065, y - 0.02, at, '#8f948f', 0, 0, 0.3);
    }
  }
  // Over the windows and doors: the letterboard, the rain strip, the round shoulder of the roof.
  drawOut(b, [[x, HEAD], [x, 3.52]], z0, z1, CREAM);
  drawOut(b, [[x, 3.52], [x + 0.005, 3.7]], z0, z1, VIOLET);
  b.box(0.05, 0.03, L, x - 0.015, 3.72, z, '#8a8c90');
  drawOut(b, [[x + 0.005, 3.72], [x + 0.03, 3.88], [x + 0.11, 4.04], [x + 0.27, 4.18], [x + 0.55, 4.29], [x + 1.1, 4.37], [x + COACH.wide / 2, 4.4], [x + COACH.wide - 0.55, 4.29], [x + COACH.wide, 3.8]], z0, z1, '#8d9094');
  if (close) for (let k = -L / 2 + 0.7; k < L / 2; k += 1.45) drawOut(b, [[x, 3.74], [x + 0.022, 3.89], [x + 0.1, 4.055], [x + 0.26, 4.196], [x + 0.55, 4.306]], z + k - 0.02, z + k + 0.02, '#7c7f84');
  for (const d of DOORS) {
    // A doorway: its frame, the door slid back but for its edge, the poles, the step.
    for (const e of [-1, 1]) {
      b.box(0.1, HEAD - FLOOR, 0.05, x + 0.04, (HEAD + FLOOR) / 2, z + d + e * (DOOR / 2 + 0.005), '#e0a92c');
      b.tube([[x - 0.02, 1.35, z + d + e * (DOOR / 2 + 0.12)], [x - 0.075, 1.42, z + d + e * (DOOR / 2 + 0.12)], [x - 0.075, 2.3, z + d + e * (DOOR / 2 + 0.12)], [x - 0.02, 2.37, z + d + e * (DOOR / 2 + 0.12)]], 0.014, STEEL, 0.3, 6);
      b.cylinder(0.019, EAVES - FLOOR, x + POLE.in, (EAVES + FLOOR) / 2, z + d + e * POLE.off, STEEL, 8);
    }
    b.box(0.045, HEAD - FLOOR - 0.04, 0.3, x + 0.13, (HEAD + FLOOR) / 2, z + d + DOOR / 2 - 0.12, '#8d9196');
    b.box(0.3, 0.04, DOOR, x + 0.02, FLOOR - 0.03, z + d, '#74777c');
    b.box(0.06, 0.06, DOOR, x + 0.04, HEAD - 0.03, z + d, '#e0a92c');
  }
}

/**
 * A coach of a local train standing along z, its near side at `x`: open doorways and a band of barred
 * windows, with the inside of it to be seen through them, and people in there on their way home.
 * `close`: near enough to the camera for the handles, the shutters and the ribs to show.
 */
export function coach(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, people: readonly Passenger[], rng: Rng, many: number, close = true): void {
  const L = COACH.len;
  const W = COACH.wide;
  const cx = x + W / 2;
  const was = b.surface;
  b.surface = Surf.None;
  nearSide(b, x, z, close);
  // The far side, the ends, the bellows to the next coach, and what is under the floor.
  const far = x + W - 0.04;
  b.box(0.08, SILL - 0.45, L, far, (SILL + 0.45) / 2, z, VIOLET);
  b.box(0.08, EAVES - HEAD, L, far, (EAVES + HEAD) / 2, z, CREAM);
  for (const s of [-1, 1]) b.box(W - 0.12, EAVES - 0.5, 0.08, cx, (EAVES + 0.5) / 2, z + s * (L / 2 - 0.05), '#3c3550');
  b.box(1.5, 2.3, COACH.pitch - L + 0.02, cx, FLOOR + 1.15, z - L / 2 - (COACH.pitch - L) / 2, '#1e1e22');
  b.box(W - 0.5, 0.5, L - 1, cx, 0.7, z, '#232226');
  b.surface = Surf.Generic;
  b.box(W, 0.1, L, cx, FLOOR - 0.05, z, '#55524c');
  // Inside: cream walls, the windows across the aisle, tubes along the ceiling, rails with handles, benches.
  b.surface = Surf.None;
  b.box(W - 0.1, 0.06, L - 0.1, cx, EAVES, z, '#cfc8b4');
  b.box(0.04, SILL - FLOOR, L - 0.2, x + W - 0.11, (SILL + FLOOR) / 2, z, '#b9bfb4');
  b.box(0.04, EAVES - HEAD, L - 0.2, x + W - 0.11, (EAVES + HEAD) / 2, z, '#d8cfb4');
  glow.box(0.02, HEAD - SILL, L - 0.2, x + W - 0.05, (SILL + HEAD) / 2, z, '#9a8878');
  for (let k = -9; k <= 9; k += 1.45) b.box(0.06, HEAD - SILL, 0.2, x + W - 0.1, (SILL + HEAD) / 2, z + k, '#b5b3a0');
  for (const y of [2.26, 2.4, 2.54]) b.box(0.018, 0.018, L - 0.3, x + W - 0.12, y, z, '#6b6e74');
  for (const dx of [0.95, 2.4]) glow.box(0.08, 0.04, L - 1.4, x + dx, EAVES - 0.05, z, '#ffe9c4');
  for (const dx of RAILS) {
    b.box(0.032, 0.032, L - 0.6, x + dx, 3.02, z, STEEL);
    if (close) for (let k = 0; k < 31; k++) {
      const at = z - 9.3 + k * HANDLE_STEP;
      if (dx === RAILS[0] && DOORS.some((d) => Math.abs(at - z - d) < DOOR / 2)) continue;
      b.box(0.012, 0.15, 0.022, x + dx, 2.94, at, '#33353a');
      for (const e of [-1, 1]) b.box(0.014, 0.05, 0.014, x + dx, 2.86, at + e * 0.045, '#e6e0d0');
      b.box(0.022, 0.022, 0.11, x + dx, HANDLE_Y, at, '#e6e0d0');
    }
  }
  for (const d of DOORS) b.cylinder(0.025, EAVES - FLOOR, cx, (EAVES + FLOOR) / 2, z + d, STEEL, 8);
  for (let k = -8.6; k < 9; k += 1.72) if (DOORS.every((d) => Math.abs(k - d) > 1.2)) {
    b.rbox(1.2, 0.07, 0.44, x + 2.85, FLOOR + 0.45, z + k, '#3b6a92', 0.03, 1);
    b.rbox(1.2, 0.5, 0.06, x + 2.85, FLOOR + 0.78, z + k - 0.24, '#3b6a92', 0.03, 1);
    b.box(0.05, 0.42, 0.36, x + 2.4, FLOOR + 0.21, z + k, '#8d9196');
  }
  b.surface = was;
  if (many) board(b, x, z, people, rng, many, close);
}

/** Puts them in: each one stands where the hand is on a handle or a pole. */
function board(b: GeoBuilder, x: number, z: number, people: readonly Passenger[], rng: Rng, many: number, close: boolean): void {
  const m = new THREE.Matrix4();
  const off = new THREE.Vector3();
  const stand = (p: Passenger, hx: number, hz: number, yaw: number, near = close): void => {
    m.makeRotationY(yaw);
    off.set(p.hand[0], 0, p.hand[1]).applyMatrix4(m);
    b.addBuilt(near ? p.geo : p.far, m.setPosition(hx - off.x, FLOOR, hz - off.z));
  };
  const of = (h: Hold): Passenger[] => people.filter((p) => p.holds === h);
  const [handle, pole, none] = [of('handle'), of('pole'), of('none')];
  // One in each doorway, leaning out to see what it is; the hand on the pole inside.
  DOORS.forEach((d, i) => {
    const p = pole[(i + rng.int(0, 1)) % pole.length]!;
    const e = p.hand[0] > 0 ? 1 : -1;
    stand(p, x + POLE.in, z + d + e * POLE.off, -Math.PI / 2 + e * 0.25);
  });
  for (let i = 0; i < many; i++) {
    const want = -9 + ((i + rng.range(0.3, 0.7)) * 18) / many;
    const k = Math.round((want + 9.3) / HANDLE_STEP);
    const at = -9.3 + k * HANDLE_STEP;
    const byDoor = DOORS.some((d) => Math.abs(at - d) < DOOR / 2 + 0.3);
    const rail = RAILS[byDoor || i % 2 ? 1 : 0];
    // Most of them turned to the platform to see what it is.
    const yaw = -Math.PI / 2 + rng.range(-0.55, 0.55);
    if (i % 5 === 4) stand(none[i % none.length]!, x + rail + 0.35, z + at, yaw, close && rail === RAILS[0]);
    else stand(handle[(i + rng.int(0, 1)) % handle.length]!, x + rail, z + at, yaw, close && rail === RAILS[0]);
  }
}
