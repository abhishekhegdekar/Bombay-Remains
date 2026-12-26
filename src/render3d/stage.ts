import * as THREE from 'three';
import { present, shadowRes, shadowSoft } from './post';
import { clearBend } from './bend';
import { seeStandIns } from './shadows';
import { warmScene } from './warm';
import { GeoBuilder, setMesh } from './geo';
import { dispenserIsland } from './forecourt';
import { sward, verge } from './flora';
import { cushions, stopFields, stopRoad } from './stopLand';
import { ghatCliff } from './terrain';
import { campGate, campYard, CampSmoke } from './campSet';
import { crowdClock } from './crowd';
import { shapedCar } from './cars';
import { SceneRide } from './sceneRide';
import { ParkedCar, SEATS } from './boarding';
import { govtSign } from './staffParking';
import { Bedroom, holdInBed } from './bedroom';
import { BEATS, BOOTH, IN_BED, type Beat, type BeatName, type BedHold, type Hold, type Mark } from './blocking';
import { COMPANY, type Company, type CompanyName, type Extra } from './company';
import { EXTRA_LOOKS } from './extraLooks';
import { InHand, LONG } from './held';
import { speech, stand, strike } from './poses';
import { STOP_PROPS, TEMPLE } from './stopProps';
import { BUILD_INDOOR, INDOOR_LIGHT, INDOOR_SUV, PARKED, WORKSHOP_AT, type Indoor } from './indoorSets';
import { buildShowroom, paintShowroomArt, TABLE_H } from './showroom';
import { addSurfaces, Surf } from './surfaces';
import { addSway, leafLight, wind } from './wind';
import { addWreck, randomWreck, wreckSize, type WreckOptions } from './wrecks';
import { Placer, grow, type Footprint } from './placement';
import { Rng } from '../core/rng';
import { BUILD_CHECKPOINT, groundBack, groundColour, isCheckpointSet, milestone, poles, regionTree, signMesh, type Region, type SetKit, type SignReq } from './checkpoints';
import { beachAt, BUILD_STORY, isStorySet } from './storySets';
import { waterStrip, WaterMaterial } from './water';
import { dhaba, inDhaba } from './dhaba';
import { Falls, wetRock } from './falls';
import { Butterflies, BUTTERFLIES } from './butterflies';
import { Outdoors, OUTSIDE, type Outside } from './outdoors';
import { HaloLayer, SkyDome, skyFor } from './atmosphere';
import { FireLayer } from './fire';
import { patchyGround } from './peaks';
import { softDots } from './softDots';
import { stainMesh, type Stain, type Trail } from './stains';
import { buildHorizon } from './horizon';
import { isVista, VISTAS, type Vista } from './vista';
import { NightRide } from './nightRide';
import { hillTemple } from './temple';
import { templeStop } from './templeYard';
import { handRadio } from './handRadio';
import { guardHand, POINT, RADIO, waveHand, type Stance } from './stances';
import { Dog } from './dogRig';
import { Figure, sexOf, type Expression, type Look } from './rig';
import { LOOKS, NIGHT_LOOKS, SURVIVOR_LOOKS } from './familyLooks';
import { NAMED } from './namedLooks';
import type { Act, SceneBg, Speaker, TimeOfDay } from '../data/campaign';
import { byFalls, type Mood, type Shot } from '../systems/staging';

/**
 * Story scenes played in the 3D world: the family stands by the SUV in a small set built from
 * the game's own pieces (a toll plaza, a dhaba, a ghat lookout, a pump, a workshop, the camp
 * fence), and every line of dialogue gets a camera: wide, two-shot, over-the-shoulder, close-up,
 * or held on the SUV for the radio. The camera pushes in slowly through a line and sways by hand
 * when it is tense. The speaker's mouth moves and they gesture; everyone else turns to look.
 */

export interface StageCast {
  /** Sheru has joined. */
  dog: boolean;
  /** The survivor in this scene, if one speaks. */
  survivor: string | null;
  /** Survivors already riding along (up to two stand by the SUV). */
  crew: number;
  /** Their names, so each wears their own clothes. */
  crewNames?: readonly string[];
  paint?: string;
  /** Where the stop is: its name goes on the milestone. */
  place?: string;
  /** The country it is in, for the shared sets' trees and ground. */
  region?: Region;
  /** A room instead of a roadside stop (see indoorSets.ts). */
  indoor?: Indoor;
  /** The survivor walks in on one of the lines, so starts off the set. */
  enters?: boolean;
  /** The mission here is behind them, not ahead. */
  after?: boolean;
  /** At the camp: still on the road before the shut gate, not in the yard inside. */
  outside?: boolean;
  /** Who else is here, and what else stands here (company.ts). */
  company?: CompanyName;
  /** The beats its lines use, so that only the people they need are made. */
  beats?: readonly BeatName[];
}

/** How bright the picture is, so a scene looks the same whatever was on the screen before it. */
const EXPOSURE: Record<TimeOfDay, number> = { night: 1.28, dawn: 1.14, day: 1.42, dusk: 1.2 };

/** How far off the set a walk-in starts, and how long the walk takes (s). */
const ENTER_FROM: [number, number] = [6.5, -1.5];
const ENTER_TIME = 2.2;

interface Actor {
  who: Speaker | 'crew';
  fig: Figure;
  x: number;
  z: number;
  face: number;
  phase: number;
  /** Where they stand when not walking in or hugging. */
  mx: number;
  mz: number;
  /** Where they stand on this line: their mark, or in someone's arms. */
  tx: number;
  tz: number;
  /** Seconds into a walk-in (NaN when not walking; -1 waiting off the set). */
  walk: number;
  /** How far the head is turned toward whoever is talking (eased). */
  look?: number;
  /** How they hold their arms while listening, and how far into it they are (eased 0..1). */
  stance?: Stance;
  stanceK?: number;
  /** How much their hands talk (eased), so an arm comes down as the line ends instead of dropping. */
  gest?: number;
  /** One of the others at this stop (company.ts), by name there. */
  extra?: string;
  /** Where they are between beats, for those with a place of their own; null once they have gone. */
  home?: Mark | null;
  /** The place at this stop of somebody who only comes on later. */
  own?: Mark;
  /** Which line they turn up on. */
  since?: number;
  /** Where the line has them, and how. */
  mark?: Mark | null;
  hold?: Hold;
  /** How high the ground is under them, or their seat; and the ground a seat stands on. */
  y: number;
  /** Their mark says how high they are; without that they stand on the ground wherever they are. */
  ownY?: boolean;
  seat?: number;
  /** Picks which of the small ways of sitting and holding things is theirs. */
  phase0: number;
  hand?: InHand;
}

const UP = new THREE.Vector3(0, 1, 0);
/** How far to either side the camera may go in each room. */
const ROOM_X: Record<Indoor, [number, number]> = { home: [-3.5, 5.2], landing: [-4.2, 5.8], basement: [-12, 5], workshop: [-7, 7] };

/** A hand held out low to a dog, palm up. */
const KNEEL_REACH = { at: new THREE.Vector3(0.12, 0.02, 0.44), fingers: new THREE.Vector3(-0.1, -0.35, 1), palm: new THREE.Vector3(-0.2, 1, 0.3), pole: new THREE.Vector3(0.5, -1, -0.3) };

/** A repeatable 0..1 from two numbers, so the same line always plays the same way. */
function hash01(a: number, b: number): number {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * How someone holds their arms while they listen, or once they have said their piece: hands clasped
 * or one at the strap of a bag when it is sad, ready when it is tense, and at ease in one of seven
 * ways otherwise. Children clasp their hands or hold on to the strap of a satchel.
 */
export function stanceFor(mood: Mood, r: number, child: boolean, masc: boolean): Stance {
  if (child) return r < 0.32 ? 'clasp' : r < 0.6 ? 'strap' : 'none';
  if (mood === 'tense') return r < 0.3 ? 'strap' : r < 0.5 ? 'hip' : r < 0.62 ? (masc ? 'belt' : 'fold') : 'none';
  if (mood === 'sad') return r < 0.5 ? 'clasp' : r < 0.72 ? 'strap' : r < 0.86 ? 'chin' : 'none';
  if (r < 0.24) return 'fold';
  if (r < 0.4) return masc ? 'belt' : 'hip';
  if (r < 0.54) return 'clasp';
  if (r < 0.68) return 'chin';
  if (r < 0.8) return 'strap';
  if (r < 0.92) return masc ? 'hips' : 'hip';
  return 'none';
}

const LIGHT: Record<TimeOfDay, { sky: string; hemiSky: string; hemiGround: string; hemi: number; sun: string; sunI: number; fog: [number, number] }> = {
  night: { sky: '#141826', hemiSky: '#8090c0', hemiGround: '#2a2622', hemi: 0.9, sun: '#a9bcff', sunI: 0.7, fog: [18, 70] },
  dawn: { sky: '#e3ad94', hemiSky: '#ffe2c8', hemiGround: '#4f3e34', hemi: 1.3, sun: '#ffbe80', sunI: 1.6, fog: [30, 110] },
  day: { sky: '#c4dcdc', hemiSky: '#e4eef0', hemiGround: '#544c3e', hemi: 1.4, sun: '#fff0d4', sunI: 1.6, fog: [40, 140] },
  dusk: { sky: '#74506a', hemiSky: '#f4b8a4', hemiGround: '#3a2a30', hemi: 1.2, sun: '#ffa67a', sunI: 1.3, fog: [25, 100] },
};

/**
 * The SUV is pulled over on the road behind and to the left of the group, side-on, so it sets the
 * scene in the wide shot and stays out of the people's shots.
 */
const SUV_X = -10.5;
const SUV_Z = -5.2;
const SUV_YAW = Math.PI / 2 + 0.12;
/** The falls at the viewpoint: middle and width of each sheet of water. */
const STAGE_FALLS = [[3.6, 1.3], [6.2, 2.6], [8.7, 1.0]] as const;

/**
 * Ground every set keeps clear: the SUV with room round it (so nothing parks against it or
 * stands right behind it in the wide shot), the people, and the space in front of them where the
 * camera moves.
 */
export const STAGE_CLEAR: ReadonlyArray<{ f: Footprint; tag: string }> = [
  { f: grow({ x: SUV_X, z: SUV_Z, hw: 1.15, hl: 2.6, yaw: SUV_YAW }, 1.6), tag: 'suv' },
  { f: { x: 1.6, z: 2.3, hw: 3.6, hl: 2.6, yaw: 0 }, tag: 'cast' },
  { f: { x: 3.4, z: 9.5, hw: 6.5, hl: 4.8, yaw: 0 }, tag: 'camera' },
];
/** Stops on open land: fields run back from them to the hills. The others have a cliff, water or a yard of their own behind. */
const FIELDS_BEHIND: ReadonlySet<SceneBg> = new Set<SceneBg>(['road', 'radio', 'pump', 'toll', 'godown', 'clinic', 'church', 'roadblock']);
/** What the highway board at a stop says: the next towns on that road, in kilometres. */
const AHEAD: Record<string, ReadonlyArray<readonly [string, number]>> = {
  Kasara: [['IGATPURI', 18], ['NASHIK', 62]],
  Dhule: [['ERANDOL', 60], ['JALGAON', 92]],
  Erandol: [['JALGAON', 30], ['BHUSAWAL', 56]],
  Khopoli: [['LONAVALA', 16], ['PUNE', 80]],
  Kolhapur: [['NIPANI', 38], ['BELAGAVI', 110]],
  Satara: [['KARAD', 52], ['KOLHAPUR', 120]],
  Sawantwadi: [['BANDA', 12], ['PANAJI', 58]],
  Poladpur: [['KHED', 38], ['CHIPLUN', 62]],
  Goa: [['MARGAO', 33], ['KARWAR', 100]],
};
/** What the old hoardings along the road were selling. */
const HOARDINGS: ReadonlyArray<{ title: string; sub: string; bg: string; fg: string; low: string }> = [
  { title: 'TAPRI CHAI', sub: 'Two leaves and a long road home', bg: '#7a2f22', fg: '#f6e2b4', low: '#5a2018' },
  { title: 'CHANDAN SAREE HOUSE', sub: 'Wedding season · Dadar · Thane · Pune', bg: '#7a2350', fg: '#f7dfae', low: '#561636' },
  { title: 'DEVGAD MANGO FAIR', sub: 'Every May, by the old jetty', bg: '#d08a1e', fg: '#3a2410', low: '#4d7a34' },
  { title: 'GANPAT TYRE WORKS', sub: 'Retreading · Alignment · Open all night', bg: '#234f7a', fg: '#f4ead0', low: '#173654' },
  { title: 'MONSOON SALE', sub: 'Umbrellas · Raincoats · Gumboots', bg: '#1f6a5c', fg: '#f4efdc', low: '#134a40' },
];
/** Where each person stands. */
const MARK: Record<string, [number, number]> = {
  raj: [1.9, 0.9],
  tanvi: [0.5, 1.7],
  lara: [1.2, 2.7],
  survivor: [3.6, 2.0],
  crew0: [-0.6, 3.1],
  crew1: [2.9, 3.6],
  dog: [2.0, 3.0],
};

/**
 * The toll collector's cabin on the verge, up on four steel legs with a step at its door, so that a
 * dog can lie under its floor (blocking.ts has him there).
 */
function collectorsCabin(b: GeoBuilder, glow: GeoBuilder, dark: boolean): void {
  const { x, z, w, d, floor } = BOOTH;
  const top = floor + 2.05;
  b.surface = Surf.Metal;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box(0.09, floor, 0.09, x + sx * (w / 2 - 0.1), floor / 2, z + sz * (d / 2 - 0.1), '#4a4e52');
    b.box(0.22, 0.03, 0.22, x + sx * (w / 2 - 0.1), 0.03, z + sz * (d / 2 - 0.1), '#3a3d40');
  }
  // The floor frame, the corrugated walls to the sill, and a red band along the bottom.
  b.box(w + 0.06, 0.1, d + 0.06, x, floor + 0.05, z, '#3f4448');
  b.surface = Surf.None;
  b.rbox(w, 0.86, d, x, floor + 0.53, z, '#e4dfd2', 0.03);
  b.box(w + 0.02, 0.2, d + 0.02, x, floor + 0.22, z, '#b0282a');
  for (let k = 0; k <= 12; k++) for (const e of [-1, 1]) b.box(0.03, 0.62, 0.02, x - w / 2 + 0.09 + (k * (w - 0.18)) / 12, floor + 0.62, z + e * (d / 2 + 0.006), '#cbc6b8');
  // Glass all round between the posts, the sliding pane half open, and nobody behind it.
  b.surface = Surf.Pane;
  b.box(w - 0.08, 0.84, d - 0.08, x, floor + 1.38, z, dark ? '#2a3b47' : '#7fa6bc');
  b.surface = Surf.None;
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) b.box(0.07, 0.86, 0.07, x + sx * (w / 2 - 0.035), floor + 1.38, z + sz * (d / 2 - 0.035), '#d8d3c5');
  b.box(w * 0.42, 0.68, 0.03, x + w * 0.2, floor + 1.4, z + d / 2 + 0.012, dark ? '#3d5464' : '#9cc0d2');
  b.rbox(w * 0.9, 0.05, 0.26, x, floor + 0.98, z + d / 2 + 0.1, '#8d9296', 0.015, 1);
  b.rbox(w + 0.34, 0.12, d + 0.4, x, top - 0.12, z, '#c8281f', 0.03, 1);
  b.box(w + 0.18, 0.05, d + 0.24, x, top - 0.04, z, '#a8201a');
  // The step at its road end, and the tube light under the eave.
  b.surface = Surf.Metal;
  b.box(0.34, 0.04, 0.8, x + w / 2 + 0.22, floor * 0.48, z, '#5a5f63');
  for (const sz of [-1, 1]) b.box(0.04, floor * 0.48, 0.04, x + w / 2 + 0.34, floor * 0.24, z + sz * 0.36, '#4a4e52');
  b.surface = Surf.Generic;
  if (dark) glow.box(0.9, 0.04, 0.05, x, top - 0.2, z + d / 2 + 0.14, '#fff2cf');
}

/** Open ground in front of the group, clear of where they stand and of what `free` rules out. */
function openGround(rng: Rng, free: (x: number, z: number) => boolean, z0: number, z1: number): [number, number] | null {
  for (let k = 0; k < 6; k++) {
    const x = rng.range(-9, 12);
    const z = rng.range(z0, z1);
    if (offTheMarks(x, z) && free(x, z)) return [x, z];
  }
  return null;
}
/** Clear of where people stand (and the dog) and of the road behind them. */
const offTheMarks = (x: number, z: number): boolean => !(x > -1.6 && x < 4.6 && z > 0.3 && z < 4.2);

/** Weeds along the kerb and in the corners, and on grass clumps of taller grass and wild flowers in the open ground. */
function weeds(b: GeoBuilder, rng: Rng, ground: string, free: (x: number, z: number) => boolean): void {
  const was = b.surface;
  b.surface = Surf.Generic;
  for (let i = 0; i < 26; i++) {
    const x = rng.range(-10, 12);
    const z = i < 16 ? rng.range(0.35, 0.7) : rng.range(5, 11);
    if (!offTheMarks(x, z) || !free(x, z)) continue;
    const g = ['#5a6a2e', '#4a5a2a', '#6a7234', '#7a7a3a'][rng.int(0, 4)]!;
    const h = rng.range(0.12, 0.3);
    // A few thin blades leaning out from one root.
    for (let k = 0; k < 7; k++) {
      const len = h * rng.range(0.7, 1.35);
      const blade = new THREE.ConeGeometry(0.016, len, 3, 1, true).translate(0, len / 2, 0).rotateX(rng.range(0.12, 0.6)).rotateY(k * 0.9 + rng.range(0, 0.5));
      b.add(blade, k % 3 ? g : '#8a8a4a', x, 0, z);
    }
  }
  const col = new THREE.Color(ground);
  if (col.g > col.r * 1.08) for (let i = 0; i < 18; i++) {
    const p = openGround(rng, (x, z) => [-0.5, 0, 0.5].every((dx) => free(x + dx, z - 0.4) && free(x + dx, z) && free(x + dx, z + 0.4)), 1.2, 12);
    if (p) verge(b, rng, p[0] - 0.5, p[0] + 0.5, p[1] - 0.4, p[1] + 0.4, rng.int(3, 7));
  }
  b.surface = was;
}

/** Long grass in the wind along both sides of the road and in front, clear of the people and of what `free` rules out. */
function kerbGrass(b: GeoBuilder, rng: Rng, ground: string, free: (x: number, z: number) => boolean): void {
  const col = `#${new THREE.Color(ground).lerp(new THREE.Color('#6d8040'), 0.6).getHexString()}`;
  const share = GeoBuilder.leafFine ? 1 : 0.25;
  const clear = (x: number, z: number): boolean => (x < -2 || x > 5 || z > 5) && free(x, z);
  for (const s of [-1, 1]) {
    sward(b, rng, s * 1.5, s * 30, 0.4, 1.2, 420 * share, col, clear);
    sward(b, rng, s * 1.5, s * 34, -8.9, -8.15, 420 * share, col, free);
    sward(b, rng, s * 16, s * 2, 4.4, 11, 520 * share, col, clear);
  }
}

/**
 * The ground the group stands on, between them and the camera: no longer a bare sheet. Damp and
 * trodden patches, tyre ruts from the road, broken brick, and what people
 * dropped as they ran: paper, bottles, a slipper, flattened cardboard, a carrier bag. All of it
 * lies flat (under 15 cm), keeps off the actors' marks and is merged into the set's one mesh.
 */
function groundDetail(b: GeoBuilder, stains: Stain[], trails: Trail[], rng: Rng, ground: string, wet: boolean): void {
  const col = new THREE.Color(ground);
  const shade = (k: number): string => `#${col.clone().multiplyScalar(k).getHexString()}`;
  const spot = (z0: number, z1: number): [number, number] | null => openGround(rng, () => true, z0, z1);
  const pick = <T,>(a: readonly T[]): T => a[rng.int(0, a.length)]!;
  const was = b.surface;
  b.surface = Surf.Generic;
  // On the lookout's grass the wall stands at 5.6: no water under it.
  const grass = col.g > col.r * 1.08;
  // Trodden and damp patches: soft darker marks on the ground.
  for (let i = 0; i < 14; i++) {
    const p = spot(0.6, 11);
    if (p) stains.push({ x: p[0], z: p[1], rx: rng.range(0.8, 2.2), rz: rng.range(0.6, 1.5), ry: rng.range(0, Math.PI), col: shade(0.45), a: rng.range(0.16, 0.34) });
  }
  // Puddles after the rain: a damp rim, and still water that holds the sky.
  if (wet || rng.chance(0.6)) {
    for (let i = 0; i < 3; i++) {
      const p = spot(grass ? 6.8 : 4.5, 10);
      if (!p) continue;
      const rx = rng.range(0.45, 0.95);
      const rz = rng.range(0.28, 0.5);
      const ry = rng.range(0, Math.PI);
      stains.push({ x: p[0], z: p[1], rx: rx * 1.6, rz: rz * 1.75, ry, col: shade(0.35), a: 0.6, edge: 0.55 });
      stains.push({ x: p[0], z: p[1], rx, rz, ry, col: shade(0.28), a: 0.92, water: true });
      // What is left of it in the next hollow or two.
      for (let k = rng.int(1, 4); k > 0; k--) {
        const [a, far, s] = [rng.range(0, Math.PI * 2), rng.range(1.25, 1.6), rng.range(0.2, 0.42)];
        const [qx, qz] = [p[0] + Math.cos(a) * rx * far, p[1] + Math.sin(a) * rx * far * 0.8];
        if (!offTheMarks(qx, qz)) continue;
        stains.push({ x: qx, z: qz, rx: rx * s * 1.7, rz: rx * s * 1.1, ry: ry + a, col: shade(0.35), a: 0.5, edge: 0.5 });
        stains.push({ x: qx, z: qz, rx: rx * s, rz: rx * s * 0.6, ry: ry + a, col: shade(0.28), a: 0.9, water: true });
      }
    }
  }
  // Tyre ruts curving off the road.
  const rx = rng.range(-8, -3);
  for (const off of [-0.8, 0.8]) trails.push({ pts: Array.from({ length: 13 }, (_, k) => [rx + off + k * 0.1 + k * k * 0.03, 0.4 + k * 0.72] as const), w: 0.42, col: shade(0.4), a: 0.4 });
  // Broken brick and stones.
  for (let i = 0; i < 10; i++) {
    const p = spot(0.6, 10);
    if (!p) continue;
    b.box(rng.range(0.1, 0.22), 0.07, rng.range(0.08, 0.12), p[0], 0.03, p[1], pick(['#8a4a32', '#7a6a5a', '#9a5a3a']), 0, rng.range(0, 3), 0);
  }
  // What people dropped.
  for (let i = 0; i < 12; i++) {
    const p = spot(0.8, 10);
    if (!p) continue;
    const [x, z] = p;
    const r = rng.range(0, Math.PI * 2);
    switch (i % 6) {
      case 0: b.ellipsoid(0.07, 0.05, 0.06, x, 0.03, z, '#e8e4da', 6); break; // crumpled paper
      case 1: b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8).rotateZ(Math.PI / 2), pick(['#9ac8e0', '#cfe6d8', '#e8f0f4']), x, 0.035, z, 0, r, 0); break; // a bottle
      case 2: b.box(0.1, 0.02, 0.26, x, 0.01, z, pick(['#3a5a8a', '#7a3a34', '#2a2a2e']), 0, r, 0); break; // a slipper
      case 3: b.box(rng.range(0.4, 0.7), 0.01, rng.range(0.3, 0.5), x, 0.006, z, '#a88a5a', 0, r, 0); break; // flattened cardboard
      case 4: b.ellipsoid(0.14, 0.05, 0.1, x, 0.03, z, pick(['#e8e4da', '#3a6a3a', '#5a5a9a']), 7, 0, r, 0); break; // a carrier bag
      default: b.box(0.21, 0.004, 0.3, x, 0.004, z, '#d8d2c2', 0, r, 0); // a sheet of newspaper
    }
  }
  b.surface = was;
}

/** Everywhere that somebody stands in the course of a scene. */
function footprints(cast: StageCast): (readonly [number, number])[] {
  const at: (readonly [number, number])[] = [...Object.values(MARK), ...(cast.survivor === 'Sister Agnes' ? KID_MARKS : [])];
  const stop: Company | null = cast.company ? COMPANY[cast.company] : null;
  for (const p of Object.values<Extra>(stop?.people ?? {})) at.push(p.at);
  for (const name of cast.beats ?? []) {
    const beat: Beat = BEATS[name];
    for (const m of [beat.raj, beat.tanvi, beat.lara, beat.survivor, beat.dog, ...Object.values(beat.others ?? {})]) if (m && m !== 'come') at.push(m.at);
  }
  return at;
}

/** Speakers heard but not seen: nobody stands on the set for them. */
export const VOICES: ReadonlySet<string> = new Set(['Radio voice', 'Joshi uncle']);

/** School children who came with Sister Agnes. */
const SCHOOLKIDS: Look[] = [
  { skin: '#b98260', hair: '#1a1410', hairStyle: 'short', top: '#f2f0ea', top2: '#2a3a6a', topStyle: 'school', legs: '#2a3a6a', shoes: '#1c1c1e', height: 0.6, build: 0.85, headScale: 1.3, extras: ['backpack'] },
  { skin: '#c99272', hair: '#1a1410', hairStyle: 'ponytail', top: '#f2f0ea', top2: '#2a3a6a', topStyle: 'school', legs: '#2a3a6a', shoes: '#1c1c1e', height: 0.56, build: 0.82, headScale: 1.32, extras: ['lashes'] },
  { skin: '#a87452', hair: '#1a1410', hairStyle: 'messy', top: '#f2f0ea', top2: '#2a3a6a', topStyle: 'school', legs: '#2a3a6a', shoes: '#1c1c1e', height: 0.52, build: 0.8, headScale: 1.34, extras: [] },
];
const KID_MARKS: Array<[number, number]> = [[4.5, 2.6], [4.4, 1.5], [3.9, 3.2]];

/** The 3D look for a named person, or null when they would get a generic survivor. */
export function namedLook(name: string): Look | null {
  return NAMED[name] ?? null;
}

/**
 * The face each person pulls for a line: the speaker shows the mood fully; listeners soften it,
 * and Lara is frightened rather than grim when things are tense.
 */
export function faceFor(who: Speaker | 'crew', speaker: Speaker, mood: Mood, text = ''): Expression {
  const speaking = who === speaker;
  // The words colour the speaker's face within the line's mood: a shout in a tense moment is anger,
  // a question asked calmly lifts the brows, thanks and relief bring a smile, loss brings sorrow.
  if (speaking && text) {
    const t = text.trim();
    if (mood === 'tense' && who !== 'lara' && /!\s*$/.test(t) && t.length < 90) return 'angry';
    if (mood === 'calm') {
      if (/\b(sorry|lost|gone|died|dead|miss (her|him|them|you)|buried|never came)\b/i.test(t)) return 'sad';
      if (/\b(thank|thanks|glad|we made it|love you|well done|good job)\b/i.test(t)) return 'warm';
      if (/\?\s*$/.test(t)) return 'curious';
    }
  }
  switch (mood) {
    case 'warm':
      return 'warm';
    case 'sad':
      return speaking || who !== 'crew' ? 'sad' : 'neutral';
    case 'tense':
      if (who === 'lara') return 'afraid';
      return speaking ? 'tense' : who === 'crew' ? 'neutral' : 'tense';
    default:
      return 'neutral';
  }
}

function lookFor(name: string): Look {
  if (NAMED[name]) return NAMED[name]!;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return LOOKS[SURVIVOR_LOOKS[h % SURVIVOR_LOOKS.length]!];
}

/** What is in the air at a stop: by its set first, then by the country it stands in. */
function airOf(bg: SceneBg, cast: { place?: string; region?: Region }): Outside | null {
  if (bg === 'ride') return null;
  if (bg === 'ghat' || bg === 'tunnel' || bg === 'ropeway' || bg === 'dam') return /temple/i.test(cast.place ?? '') ? 'temple' : 'ghat';
  if (bg === 'camp' || bg === 'dawn') return 'camp';
  if (bg === 'farm') return 'farm';
  if (bg === 'riverbank') return 'river';
  if (bg === 'jetty' || bg === 'beach' || bg === 'headland' || cast.region === 'coast') return 'coast';
  if (bg === 'wada' || bg === 'hall' || bg === 'bluehouse') return 'village';
  if (cast.region === 'ghat') return 'ghat';
  return cast.region === 'deccan' ? (bg === 'road' ? 'farm' : 'highway') : 'city';
}

export class StoryStage {
  /** Public for tests and the dev hook. */
  scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(42, 1, 0.2, 400);
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private readonly glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  /** Drifting dust by day, embers and moths by night: one draw call of points. */
  private motes: THREE.Points | null = null;
  private falls: Falls | null = null;
  private butterflies: Butterflies | null = null;
  /** What the wind carries and what flies here; `air` is null indoors and on the night drive. */
  private readonly outdoors = new Outdoors();
  private air: Outside | null = null;
  private moteBase: Float32Array | null = null;
  /** Fire barrels: a flickering light each. */
  private fires: THREE.PointLight[] = [];
  /** Creeks and rivers on the sets that have them; follows the set's light. */
  private readonly waterMat = new WaterMaterial();
  /** The sky as water gives it back: after sunset the lit clouds and the moon are brighter in it than the sky's own colour. */
  private readonly mirror = new THREE.Color();
  /** How high the ground is at this stop, by how far back it is: flat but for the open beach. */
  private floorAt: (z: number) => number = () => 0;
  /** The night drive, which plays inside the SUV on the move. */
  private ride: NightRide | null = null;
  /** The doors of it that stay open from a beat that keeps. */
  private doorsKept: NonNullable<Beat['doors']> = [];
  /** The Colonel's SUV in the staff parking. */
  private parked: ParkedCar | null = null;
  private vista: Vista | null = null;
  private hasWater = false;
  /** The lookout's wall and railing, taken away when a shot would look through it from close behind. */
  private rail: THREE.Mesh | null = null;
  private sun: THREE.DirectionalLight | null = null;
  private hemi: THREE.HemisphereLight | null = null;
  private readonly glowLed = new THREE.MeshBasicMaterial({ color: '#ff5a3a' });
  private actors: Actor[] = [];
  /** Raj's handheld radio: up at his face while Major Kavita (or an alert) is talking. */
  private radio: THREE.Mesh | null = null;
  private radioUp = false;
  private dog: Dog | null = null;
  private dogBark = 0;
  private dogSit = 1;
  private lamps: THREE.PointLight[] = [];
  /** Soft glows round the set's lights, and the sky. */
  private halos = new HaloLayer();
  private flames = new FireLayer();
  /** The room this scene is in, or null by the roadside. */
  private indoor: Indoor | null = null;
  /** Raj and Tanvi's bed, in the first scene. */
  private bedroom: Bedroom | null = null;
  /** Where the dog is when he has a place of his own. */
  private dogHome: Mark | null = null;
  private dogPhase = 0;
  /** This line's blocking, where it has any (blocking.ts), and its name. */
  private beat: Beat | null = null;
  private beatName: BeatName | null = null;
  /** Who and what else is at this stop. */
  private company: Company | null = null;
  /** Things on the set that move by themselves: `t` the scene's clock, `line` seconds into the line. */
  private live: Array<(t: number, line: number, beat: BeatName | null) => void> = [];
  /** Lines of this scene so far, from 0. */
  private lineI = -1;
  /** Whoever is talking, when it is somebody the picture has. */
  private talker: Actor | null = null;
  /** The room's own light, before a beat turns it down. */
  private readonly roomLight = { hemi: 1, key: 1 };
  private exposure = 1;
  private sky: SkyDome | null = null;
  private smoke: CampSmoke | null = null;
  private warmNext = false;
  /** Room on the set: what is reserved and what has been parked so far. */
  placer = new Placer();
  private t = 0;
  private lineT = 0;
  /** Lines spoken on this set so far, to vary how each one plays. */
  private lineN = 0;
  private speaker: Speaker = 'narrator';
  private mood: Mood = 'calm';
  /** What the speaker is doing on this line, and who they hug. */
  private act: Act | null = null;
  private actBy: Actor | null = null;
  private actWith: Actor | null = null;
  /** Camera position and target for this line: a start and an end for the push-in. */
  private readonly camFrom = new THREE.Vector3();
  private readonly camTo = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private portrait = false;
  active = false;

  /** The light in the leaves of this scene. */
  private readonly leafGlow = { value: new THREE.Color(0) };

  private freeTo = 1;
  /** How long this line takes to say, in seconds. */
  private sayFor = 3;
  /** The picture is checked for cut-off heads once everybody has taken their pose. */
  private fitDue = false;
  private shiftBy = 0;

  constructor(private readonly gl: THREE.WebGLRenderer) {
    addSway(this.mat, this.leafGlow, { value: 40 });
    addSurfaces(this.mat);
  }

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    this.portrait = w < h;
    this.camera.fov = this.portrait ? 60 : 42;
    this.shift();
    this.camera.updateProjectionMatrix();
  }

  /** How much of the picture (from the top, 0 to 1) the dialogue box leaves free on the next line. */
  framed(freeTo: number): void {
    this.freeTo = THREE.MathUtils.clamp(freeTo, 0.35, 1);
  }

  /**
   * Slides the whole picture up, so that whoever is talking stands in the part the box leaves free.
   * The lens shift of a view camera: nothing leans, and the shot stays the shot it was.
   */
  private shift(k = this.shiftBy): void {
    this.shiftBy = k;
    // From the middle of the frame to the middle of what is free, under the bar along the top.
    const by = Math.max(0, 0.5 - (0.07 + this.freeTo) / 2) * k;
    if (by < 0.005) this.camera.clearViewOffset();
    else this.camera.setViewOffset(1000 * this.camera.aspect, 1000, 0, by * 1000, 1000 * this.camera.aspect, 1000);
  }

  /** Builds the set for a backdrop, lit for a time of day, with the family and anyone else in it. */
  build(bg: SceneBg, time: TimeOfDay, cast: StageCast): void {
    this.dispose();
    this.scene = new THREE.Scene();
    this.active = true;
    this.warmNext = true;
    this.t = 0;
    const room = cast.indoor;
    this.indoor = room ?? null;
    this.floorAt = bg === 'beach' ? beachAt : () => 0;
    this.exposure = room ? EXPOSURE.night : EXPOSURE[time];
    const lit = room ? INDOOR_LIGHT[room] : null;
    const L: (typeof LIGHT)[TimeOfDay] = isVista(bg) ? VISTAS[bg].light(!!cast.after) : lit ? { ...LIGHT.night, sky: lit.dark, hemiSky: lit.top, hemiGround: lit.ground, hemi: lit.hemi, sun: lit.key, sunI: lit.keyI, fog: [20, 90] as [number, number] } : LIGHT[time];
    const sky = new THREE.Color(L.sky);
    this.scene.background = sky;
    // Some places have a whole country to see.
    this.camera.far = isVista(bg) ? VISTAS[bg].far : 400;
    this.camera.updateProjectionMatrix();
    // Mist hangs in every ghat; where the words say fog, the cliff itself goes into it.
    const mist: readonly [number, number] = bg === 'ride' ? [22, 125] : bg === 'radio' && /kasara/i.test(cast.place ?? '') ? [6, 30] : bg !== 'ghat' ? L.fog : /kashedi/i.test(cast.place ?? '') ? [5, 27] : [10, 45];
    this.scene.fog = new THREE.Fog(sky, mist[0], mist[1]);
    const hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemi);
    this.scene.add(hemi);
    this.hemi = hemi;
    const sun = new THREE.DirectionalLight(L.sun, L.sunI);
    this.sun = sun;
    // From the side rather than over the camera's shoulder: shadows fall across the ground beside
    // people, where they are seen, instead of hiding behind them.
    if (room) sun.position.set(-9, 26, 13);
    else sun.position.set(-24, 26, 4);
    // Shadows when the game draws them: a small box around the group, so the map stays sharp.
    if (this.gl.shadowMap.enabled) {
      sun.castShadow = true;
      seeStandIns(sun);
      // Soft-edged, finer shadows on desktops; phones keep the lighter map.
      const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
      sun.shadow.mapSize.setScalar(shadowRes(coarse));
      sun.shadow.radius = shadowSoft(3);
      const sc = sun.shadow.camera;
      sc.left = -14;
      sc.right = 14;
      sc.top = 14;
      sc.bottom = -14;
      sc.near = 1;
      sc.far = 80;
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.03;
    }
    this.scene.add(sun, sun.target);
    [this.roomLight.hemi, this.roomLight.key] = [L.hemi, L.sunI];
    // A cool rim from behind, so people stand out from the set.
    const rim = new THREE.DirectionalLight(time === 'day' ? '#cfe2ff' : time === 'dawn' ? '#ffd0b0' : '#7d9cff', time === 'day' ? 0.55 : 0.8);
    if (room) rim.intensity = 0.4;
    rim.position.set(6, 9, -22);
    this.scene.add(rim);
    const dark = !!room || time === 'night' || time === 'dusk';
    this.mirror.copy(this.scene.background as THREE.Color);
    if (time === 'dusk') this.mirror.lerp(new THREE.Color('#ffb8a0'), 0.45);
    else if (time === 'night') this.mirror.lerp(new THREE.Color('#5a7aa8'), 0.7);
    leafLight(this.leafGlow.value, dark ? 1 : 0, GeoBuilder.leafFine);
    this.placer = new Placer();
    this.company = cast.company ? COMPANY[cast.company] : null;
    this.lineI = -1;
    this.live = [];
    this.dogHome = null;
    this.beat = null;
    this.beatName = null;
    this.talker = null;
    if (bg === 'ride') {
      this.ride = new NightRide(this.scene, this.mat, this.glowMat, cast.paint, cast.region, { top: L.hemiSky, low: L.sky, ground: '#0c0c10', lamps: 0.4, night: true });
      this.backdrop('night', cast.region, L, dark);
      this.sky = new SkyDome(skyFor(time, L.sky));
      this.scene.add(this.sky.mesh);
      this.speak('narrator', 'calm', 'wide');
      return;
    }
    for (const c of STAGE_CLEAR) this.placer.reserve(c.f, c.tag);
    if (room) this.buildIndoor(room);
    else {
      this.buildSet(bg, dark, cast);
      if (!this.vista) this.backdrop(bg, cast.region, L, dark);
    }
    this.addMotes(dark);
    this.air = room ? null : airOf(bg, cast);
    const temple = this.air === 'temple';
    this.outdoors.set(this.air, { night: time === 'night', yard: temple ? { x: 8.8, z: -7.1, r: 1.5 } : bg === 'wada' || bg === 'hall' || bg === 'church' ? { x: 7.4, z: 5.2, r: 1.4, n: 7 } : undefined });
    this.scene.add(this.outdoors.root);
    // Butterflies over the flowers in the green places, in daylight.
    if (!room && time === 'day' && (bg === 'ghat' || bg === 'dawn')) {
      this.butterflies = new Butterflies();
      this.butterflies.scatter([[-4, 3.4], [5, 3.8], [-1.5, 4.6], [8, 3], [3.5, 4.8], [-7, 4]]);
      this.butterflies.setCount(BUTTERFLIES * 0.5);
      this.butterflies.size = 0.34;
      this.scene.add(this.butterflies.mesh);
    }
    // The SUV, parked with its headlights on after dark.
    const ride = room === 'basement' ? null : new SceneRide('rig', cast.paint, this.mat, { top: L.hemiSky, low: L.sky, ground: dark ? '#0c0c10' : '#4a443c', lamps: dark ? 0.4 : 0, night: dark });
    ride?.lamps(room ? 0.15 : dark ? 1 : 0, dark && !room ? 0.3 : 0);
    // In the parking it is the one from the level before, whose doors open on its cabin.
    const suv = room === 'basement' ? new THREE.Group() : ride!.group;
    if (room === 'basement') {
      this.parked = new ParkedCar(suv, this.mat, cast.paint ?? '#5f6a4c', 0, new THREE.Color(INDOOR_LIGHT.basement.dark));
      suv.add(govtSign());
    }
    suv.rotation.y = SUV_YAW;
    suv.position.set(SUV_X, 0, SUV_Z);
    const bay = room ? INDOOR_SUV[room] : undefined;
    if (bay) {
      suv.position.set(bay[0], room === 'workshop' ? TABLE_H : 0, bay[1]);
      suv.rotation.y = bay[2];
    }
    if (!room || bay) this.scene.add(suv);
    if (room === 'basement') for (const c of PARKED) {
      const car = new SceneRide(() => {
        const g = new GeoBuilder();
        shapedCar(g, 0, 0, c);
        return g.build();
      }, undefined, this.mat, { top: L.hemiSky, low: L.sky, ground: '#0c0c10', lamps: 0.3, night: true });
      car.group.position.set(c.x, 0, c.z);
      car.group.rotation.y = c.yaw;
      this.scene.add(car.group);
    }
    if (dark && !room) {
      // (Even a long way out, as in the night drive.)
      const head = new THREE.SpotLight('#fff1c8', 10, 44, 0.6, 1, 0);
      head.position.set(0, 1, -2.4);
      head.target.position.set(0, 0, -16);
      suv.add(head, head.target);
      // A warm lamp over the group so faces read.
      this.lamp(2.4, 4.2, 4, '#ffcf8a', 26, false);
      // Haloes round the headlights.
      suv.updateMatrixWorld(true);
      for (const hx of [-0.62, 0.62]) {
        const p = suv.localToWorld(new THREE.Vector3(hx, 0.95, -2.35));
        this.halos.add(p.x, p.y, p.z, 0.9, '#fff4d8');
      }
    }
    // The people.
    const add = (who: Speaker | 'crew', look: Look, mark: readonly [number, number]): Actor => {
      const fig = new Figure({ ...look, rightArm: true }, this.mat);
      fig.root.position.set(mark[0], 0, mark[1]);
      this.scene.add(fig.root);
      const a: Actor = { who, fig, x: mark[0], z: mark[1], face: 0, phase: Math.random() * 6, mx: mark[0], mz: mark[1], tx: mark[0], tz: mark[1], walk: Number.NaN, y: 0, phase0: this.actors.length * 1.7 + 0.4 };
      this.actors.push(a);
      return a;
    };
    // At home they are in what they slept in.
    const wear = room === 'home' ? NIGHT_LOOKS : LOOKS;
    add('raj', wear.raj, MARK.raj!);
    {
      const radio = new THREE.Mesh(handRadio(), this.mat);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.007, 0.004), this.glowLed);
      led.position.set(-0.022, 0.116, 0.019);
      radio.add(led);
      radio.visible = false;
      this.actors[0]!.fig.holdInFist(radio, 0.7);
      this.radio = radio;
    }
    add('tanvi', wear.tanvi, MARK.tanvi!);
    add('lara', wear.lara, MARK.lara!);
    if (cast.survivor && !VOICES.has(cast.survivor) && !this.company?.unseen) {
      const s = add('survivor', lookFor(cast.survivor), MARK.survivor!);
      if (this.company?.holds) this.give(s, this.company.holds);
      if (cast.enters) {
        const a = this.actors[this.actors.length - 1]!;
        a.walk = -1;
        a.x = a.mx + ENTER_FROM[0];
        a.z = a.mz + ENTER_FROM[1];
        a.fig.root.position.set(a.x, 0, a.z);
        a.fig.root.visible = false;
      }
    }
    if (cast.survivor === 'Sister Agnes') SCHOOLKIDS.forEach((k, i) => add('crew', k, KID_MARKS[i]!));
    for (let i = 0; i < Math.min(2, cast.crew); i++) {
      const name = cast.crewNames?.[cast.crewNames.length - 1 - i];
      add('crew', name ? lookFor(name) : LOOKS[SURVIVOR_LOOKS[i % SURVIVOR_LOOKS.length]!], MARK[`crew${i}`]!);
    }
    for (const [name, x] of Object.entries<Extra>(this.company?.people ?? {})) {
      // Nobody is made who no line of this scene will bring on.
      if (x.later && cast.beats && !cast.beats.some((n) => (BEATS[n] as Beat).others?.[name])) continue;
      const look = EXTRA_LOOKS[x.look] ?? lookFor(x.look);
      const a = add('crew', x.hold === 'sit' && look.topStyle === 'sari' ? { ...look, extras: [...(look.extras ?? []), 'seated'] } : look, x.at);
      Object.assign(a, { extra: name, home: x.later ? null : x, own: x, since: x.since, y: x.y ?? 0, hold: x.hold });
      if (x.has) this.give(a, x.has);
    }
    if (cast.dog) {
      const d = new Dog(this.mat);
      d.root.position.set(MARK.dog![0], 0, MARK.dog![1]);
      d.root.scale.setScalar(0.9);
      this.scene.add(d.root);
      this.dog = d;
    }
    // The sky, and the glows round every light (after the people, so nothing is left out).
    if (!room) {
      this.sky = new SkyDome(skyFor(time, L.sky));
      this.scene.add(this.sky.mesh);
    }
    const flames = this.flames.build();
    if (flames) this.scene.add(flames);
    const halos = this.halos.build(dark ? 1 : 0.45);
    if (halos) this.scene.add(halos);
    // Everyone starts facing the middle of the group.
    const c = this.centre();
    for (const a of this.actors) a.face = a.home ? a.home.face : Math.atan2(c.x - a.x, c.z - a.z);
    // Shadows: the set and the people near the camera. The far hills are outside the shadow box, so
    // they skip the shadow pass.
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.material === this.glowMat || m.userData.backdrop) return;
      // A person's skin casts through its shadow stand-in instead (see rig.ts shadowStandIn).
      // (A crowd knows for itself: whoever set it up may have left it without, far off or in the dark.)
      if (!m.customDepthMaterial) m.castShadow = !m.userData.noCast;
      m.receiveShadow = true;
    });
    this.speak('narrator', 'calm', 'wide');
  }

  /** Puts something in somebody's hand. A lamp brings its own light. */
  private give(a: Actor, what: NonNullable<Extra['has']>): void {
    let light: THREE.PointLight | undefined;
    if (what === 'lantern') {
      light = new THREE.PointLight('#ffca7a', 5, 9, 1.3);
      this.scene.add(light);
    }
    a.hand = new InHand(what, a.fig, this.mat, this.glowMat, light);
  }

  /** A light on the set. `halo` false for a fill light with nothing visible at its source. */
  private lamp(x: number, y: number, z: number, col: string, power: number, halo = true): void {
    const p = new THREE.PointLight(col, power, 18, 1.5);
    p.position.set(x, y, z);
    this.scene.add(p);
    this.lamps.push(p);
    if (halo) this.halos.add(x, y, z, 0.9 + Math.min(1, power / 30) * 1.1, col);
  }

  /**
   * Parks a wreck on the set if there is room for it: slid along the road a few metres if it would
   * touch the SUV, the people, the camera's space or another car; left out if there is no room.
   */
  private park(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, o: WreckOptions, seed: number): Footprint | null {
    const size = wreckSize(o.style, o.pose);
    const spot = this.placer.place({ x, z, hw: size.hw + (o.door ? 0.9 : 0), hl: size.hl, yaw: o.yaw }, 'wreck', { dx: 3, dz: 0, steps: 4 }, 0.5);
    if (!spot) return null;
    return addWreck(b, glow, new Rng(seed), spot.x, spot.z, o);
  }

  /** Soft marks on the ground: patches, puddles, ruts. */
  private lay(stains: readonly Stain[], trails: readonly Trail[], sky: THREE.Color): void {
    const m = stainMesh(stains, trails, sky);
    if (m) this.scene.add(m);
  }

  private add(b: GeoBuilder, glow = false): void {
    this.scene.add(glow ? new THREE.Mesh(b.build(), this.glowMat) : setMesh(b, this.mat));
  }

  /** A room: its walls take shadows but never throw them, so its lamps and the key light reach in. */
  private buildIndoor(room: Indoor): void {
    if (room === 'workshop') {
      const geo = buildShowroom();
      const g = new THREE.Group();
      g.position.set(WORKSHOP_AT[0], 0, WORKSHOP_AT[1]);
      for (const part of [geo.main, geo.floor, geo.table]) {
        const m = new THREE.Mesh(part, this.mat);
        m.userData.noCast = part !== geo.table;
        g.add(m);
      }
      const tex = new THREE.CanvasTexture(paintShowroomArt());
      tex.colorSpace = THREE.SRGBColorSpace;
      const art = new THREE.Mesh(geo.art, new THREE.MeshBasicMaterial({ map: tex, fog: false }));
      art.userData.backdrop = art.userData.ownsMaterial = true;
      g.add(new THREE.Mesh(geo.glow, this.glowMat), art);
      this.scene.add(g);
      this.lamp(1.8, 3.6, 0.8, '#ffcf96', 16, false);
      return;
    }
    const b = new GeoBuilder();
    const shell = new GeoBuilder();
    const glow = new GeoBuilder();
    const signs: SignReq[] = [];
    const stains: Stain[] = [];
    BUILD_INDOOR[room]({ b, shell, glow, lamp: (x, y, z, col, power, halo) => this.lamp(x, y, z, col, power, halo), halo: (x, y, z, size, col) => this.halos.add(x, y, z, size, col), sign: (q) => signs.push(q), stain: (q) => stains.push(q) });
    this.lay(stains, [], new THREE.Color('#5c6a72'));
    if (room === 'home') this.bedroom = new Bedroom(this.scene, this.mat, this.glowMat, this.lamps[0]!);
    this.add(b);
    const walls = new THREE.Mesh(shell.build(), this.mat);
    walls.userData.noCast = true;
    this.scene.add(walls);
    this.add(glow, true);
    const sm = signMesh(signs);
    if (sm) this.scene.add(sm);
  }

  /**
   * Underfoot: the verge, the road that runs left to right behind the group, and what lies about on them.
   * Returns what grows there, for when everything else is in its place: `free` tells it where.
   */
  private buildGround(b: GeoBuilder, bg: SceneBg, dark: boolean, cast: StageCast): (free: (x: number, z: number) => boolean) => void {
    const region = cast.region;
    const ground = (bg === 'camp' || bg === 'dawn') && !cast.outside ? '#5f5340' : groundColour(bg, region);
    // Up on a flyover or a bridge everything underfoot is concrete, and nothing grows.
    const deck = bg === 'roadblock' && groundBack(bg, cast.place) !== undefined;
    b.surface = deck ? Surf.Concrete : bg === 'ghat' || region === 'ghat' ? Surf.Grass : Surf.Sand;
    // Sets with water behind stop the ground at the bank.
    const back = groundBack(bg, cast.place);
    // The ground in soft patches (damp, dry, worn) instead of one painted sheet; the far part,
    // which the fog takes anyway, stays a plain box.
    // Inside the camp there is no road: the same trodden ground runs back to the tents.
    const yard = (bg === 'camp' || bg === 'dawn') && !cast.outside;
    const near = patchyGround({ ...(yard ? { x: 0, z: -5, width: 100, depth: 58, nx: 40, nz: 24, seed: 23 } : { x: 0, z: 9, width: 70, depth: 30, nx: 28, nz: 12, seed: bg.length * 7 + 3 }), y: -0.02, base: ground, surf: b.surface });
    b.addBuilt(near, new THREE.Matrix4());
    near.dispose();
    if (back === undefined) {
      b.box(200, 0.02, 200, 0, -0.035, 0, ground);
    } else b.box(200, 0.02, 100 - back, 0, -0.035, (100 + back) / 2, ground);
    if (!yard) {
      stopRoad(b, new Rng(hashText(cast.place ?? bg) + 5), ground, !deck);
    }
    b.surface = Surf.Generic;
    // Litter of the end of the world along the verge: stones, a cone, a dropped bag.
    for (let i = 0; i < 14; i++) {
      const x = ((i * 53) % 44) - 22;
      const z = 1.2 + ((i * 29) % 9);
      if (Math.abs(x - 1.5) < 4 && z < 5) continue;
      b.blob(0.12 + (i % 3) * 0.08, x, 0.04, z, i % 2 ? '#7a7264' : '#5e584c', 0.5);
    }
    const stains: Stain[] = [];
    const trails: Trail[] = [];
    groundDetail(b, stains, trails, new Rng(bg.length * 131 + (region?.length ?? 0) * 17 + 7), ground, back !== undefined);
    this.lay(stains, trails, dark ? this.mirror.clone().multiplyScalar(0.72) : this.mirror);
    const seed = bg.length * 37 + (region?.length ?? 0);
    return (free) => {
      if (!deck) weeds(b, new Rng(seed * 3 + 1), ground, free);
      if (region && !yard && !deck) kerbGrass(b, new Rng(seed), ground, free);
      if (!yard && !deck) cushions(b, new Rng(seed + 11), ground, (x, z) => free(x, z) && !(bg === 'ghat' && Math.abs(z - 5.6) < 0.5));
    };
  }

  /** The place: ground, a stretch of road behind the SUV, and the pieces that say where we are. */
  private buildSet(bg: SceneBg, dark: boolean, cast: StageCast): void {
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    const region = cast.region;
    const plants = isVista(bg) ? null : this.buildGround(b, bg, dark, cast);
    const fireBarrel = (x: number, z: number): void => {
      b.surface = Surf.Rock;
      b.cylinder(0.32, 0.9, x, 0.45, z, '#5a3a2a', 10);
      b.surface = Surf.Generic;
      glow.cylinder(0.28, 0.03, x, 0.915, z, '#ff7a22', 10);
      this.flames.add(x, 0.86, z, 0.95);
      const f = new THREE.PointLight('#ff8a3a', 14, 12, 1.6);
      f.position.set(x, 1.4, z);
      this.scene.add(f);
      this.fires.push(f);
      this.halos.add(x, 1.15, z, 1.5, '#ff9a4a', 1);
    };
    const treeRng = new Rng(hashText(cast.place ?? bg) * 7 + 1);
    const tree = (x: number, z: number, s = 1): void => regionTree(b, treeRng, bg === 'ghat' ? 'ghat' : region, x, z, s);
    const signs: SignReq[] = [];
    const kit: SetKit = {
      b, glow, rng: new Rng(hashText(bg) + 17), dark, place: cast.place, region, after: cast.after,
      park: (x, z, o, seed) => this.park(b, glow, x, z, o, seed),
      lamp: (x, y, z, col, power) => this.lamp(x, y, z, col, power),
      fire: fireBarrel,
      hold: (x, z, hw, hl, tag) => this.placer.reserve({ x, z, hw, hl, yaw: 0 }, tag),
      water: (z0, z1, y, colour, calm) => {
        const g = waterStrip(0, z0 - z1, -100, 100, y, colour, !calm).rotateY(Math.PI / 2);
        g.translate(0, 0, z0);
        const m = new THREE.Mesh(g, this.waterMat);
        m.userData.backdrop = true;
        this.scene.add(m);
        this.hasWater = true;
      },
      sign: (q) => signs.push(q),
      halo: (x, y, z, size, col, flicker) => this.halos.add(x, y, z, size, col, flicker),
      live: (build, f) => {
        const [lb, lg] = [new GeoBuilder(), new GeoBuilder()];
        build(lb, lg);
        const o = new THREE.Group();
        for (const [q, m] of [[lb, this.mat], [lg, this.glowMat]] as const) if (q.partCounts().length) o.add(q === lb ? setMesh(q, m) : new THREE.Mesh(q.build(), m));
        this.scene.add(o);
        this.live.push((t, line, beat) => f(o, t, line, beat));
      },
    };
    if (isVista(bg)) {
      this.vista = VISTAS[bg].make({ kit, mat: this.mat, glowMat: this.glowMat, after: !!cast.after, sun: this.sun!, hemi: this.hemi! });
      this.scene.add(this.vista.group);
      if (this.vista.sky) this.scene.add(this.vista.sky);
    } else if (isCheckpointSet(bg) || isStorySet(bg)) {
      (isStorySet(bg) ? BUILD_STORY[bg] : BUILD_CHECKPOINT[bg])(kit);
    } else if (bg === 'toll') {
      // A toll plaza seen from the verge: the road widens into lanes that run along it, split by
      // concrete islands. Each island has a booth, a boom barrier on a cabinet at its exit end and
      // hazard-striped noses. A canopy on columns spans the lanes, with the plaza's name on its edge.
      // The SUV waits in the near lane (z = SUV_Z); nothing stands in it.
      b.surface = Surf.Asphalt;
      b.box(60, 0.03, 12, -4, 0.004, -12, '#3a3b40');
      b.surface = Surf.Generic;
      const islands = [-7.7, -12.3, -16.6];
      for (const iz of islands) {
        b.surface = Surf.Concrete;
        b.rbox(9, 0.25, 1.3, -10, 0.125, iz, '#b8b2a4', 0.05);
        b.surface = Surf.Generic;
        // Black and yellow hazard noses at both ends of the island.
        for (const end of [-1, 1]) for (let k = 0; k < 4; k++) b.box(0.25, 0.27, 1.32, -10 + end * (4.38 - k * 0.25), 0.135, iz, k % 2 ? '#1c1c1e' : '#e8c020');
        // The booth: a cabin with a window band all round, a roof slab and a lamp above the window.
        const bx = -9.2;
        b.surface = Surf.Concrete;
        b.rbox(1.7, 2.3, 1.1, bx, 1.4, iz, '#e8e4da', 0.06);
        b.surface = Surf.Generic;
        b.box(1.72, 0.75, 1.12, bx, 1.85, iz, '#7fa6bc');
        for (const wx of [-0.43, 0, 0.43]) b.box(0.04, 0.75, 1.14, bx + wx, 1.85, iz, '#d8d4c8');
        b.box(2.0, 0.14, 1.4, bx, 2.62, iz, '#c8281f');
        b.box(1.72, 0.25, 1.12, bx, 0.38, iz, '#b0282a');
        // Red and white reflective bands on the island's bollards.
        for (const ox of [-3.4, 2.6]) {
          b.cylinder(0.09, 0.9, -10 + ox, 0.7, iz, '#e8e4da', 10);
          b.cylinder(0.095, 0.12, -10 + ox, 0.95, iz, '#c8281f', 10);
          b.cylinder(0.095, 0.12, -10 + ox, 0.7, iz, '#c8281f', 10);
        }
        // Boom barrier: a cabinet at the island's exit end, the arm raised on its pivot over the
        // lane to the near side, red and white stripes, a counterweight behind the pivot.
        const cx = -14.0;
        b.rbox(0.45, 1.0, 0.45, cx, 0.75, iz - 0.2, '#e8c020', 0.05);
        b.box(0.46, 0.12, 0.46, cx, 0.4, iz - 0.2, '#1c1c1e');
        b.box(0.5, 0.06, 0.5, cx, 1.28, iz - 0.2, '#2a2a2e');
        const up = 1.25;
        const L = 3.6;
        const seg = L / 8;
        for (let k = 0; k < 8; k++) {
          const d = seg * (k + 0.5);
          b.box(0.09, 0.11, seg, cx, 1.2 + Math.sin(up) * d, iz - 0.2 + Math.cos(up) * d, k % 2 ? '#e8e4da' : '#c8281f', -up);
        }
        b.box(0.2, 0.2, 0.4, cx, 1.2 - Math.sin(up) * 0.3, iz - 0.2 - Math.cos(up) * 0.3, '#3a3a3e', -up);
        // Lane arrow and stop line in the lane beyond the barrier.
        b.box(0.18, 0.035, 2.4, -15.2, 0.012, iz + 2.25, '#e8e4da');
      }
      // Near-lane stop line and a dashed lane edge, plus rumble strips before the booths.
      for (let x = -2; x > -20; x -= 2.4) b.box(1.2, 0.035, 0.12, x, 0.012, -9.95, '#e8e4da');
      for (let k = 0; k < 4; k++) b.box(0.16, 0.04, 3.6, -4.5 + k * 0.4, 0.013, -5.2, '#d8d4c8');
      // Canopy on columns that stand on the islands, so no column is in a lane.
      b.surface = Surf.Concrete;
      for (const iz of islands) for (const ox of [-3.9, 3.9]) b.box(0.4, 5.3, 0.4, -10 + ox, 2.9, iz, '#c8c2b4');
      b.surface = Surf.Generic;
      b.box(10.6, 0.45, 12.4, -10, 5.7, -12.0, '#d8d2c4');
      b.box(10.7, 0.7, 0.12, -10, 5.55, -5.75, '#c8281f');
      b.box(10.7, 0.12, 0.13, -10, 5.95, -5.74, '#e8e4da');
      signs.push({ title: (cast.place ?? 'TOLL PLAZA').toUpperCase() + ' TOLL PLAZA', bg: '#c8281f', fg: '#ffffff', w: 3.4, h: 0.46, x: -10, y: 5.55, z: -5.66 });
      if (dark) for (const iz of islands) for (const ox of [-2, 2]) glow.box(1.2, 0.06, 1.2, -10 + ox, 5.46, iz + 2.2, '#fff4d0');
      if (dark) this.lamp(-10, 5.2, -7.5, '#fff4d0', 26);
      collectorsCabin(b, glow, dark);
      tree(-24, -14);
      tree(14, -11, 1.2);
    } else if (bg === 'road') {
      dhaba(kit);
      // A van left with its door open, further down the road.
      this.park(b, glow, 13, -4.6, { style: 'van', pose: 'parked', yaw: Math.PI / 2 + 0.2, door: 1, night: dark, paint: '#2f6b8a' }, 7);
      tree(-14, -13);
      tree(15, -12, 1.2);
      this.smoke = new CampSmoke([[inDhaba(-2.6, 0)[0], 3.5, inDhaba(0, -2.4)[1]]], dark);
      this.scene.add(this.smoke.points);
    } else if (bg === 'ghat') {
      // The lookout at the top of a ghat: a stone wall and railing, then the drop, the hills in fog.
      // On its own, because the camera shoots across it: a wall in front of the lens is taken away.
      const rail = new GeoBuilder();
      rail.surface = Surf.Concrete;
      rail.box(40, 0.52, 0.42, 0, 0.26, 5.6, '#8a8478');
      rail.box(40, 0.09, 0.54, 0, 0.56, 5.6, '#a29c8e');
      rail.surface = Surf.Generic;
      for (let x = -18; x <= 18; x += 2) rail.box(0.12, 0.72, 0.12, x, 0.95, 5.6, '#e8e4da');
      for (const y of [0.88, 1.24]) rail.add(new THREE.CylinderGeometry(0.032, 0.032, 40, 8).rotateZ(Math.PI / 2), '#b8382c', 0, y, 5.6);
      this.rail = new THREE.Mesh(rail.build(), this.mat);
      this.scene.add(this.rail);
      for (let i = 0; i < 7; i++) b.blob(14 + (i % 3) * 4, -40 + i * 14, -6 - (i % 2) * 3, 40 + (i % 3) * 8, '#3f5a3a', 0.6);
      b.box(200, 0.02, 80, 0, -12, 60, '#3a4a30');
      // The hillside cut away for the road: a rock face along the far side, with boulders.
      // Basalt in lava layers with ferns on the ledges and forest on top, built along z and
      // turned to face the camera.
      const cliff = new GeoBuilder();
      ghatCliff(cliff, new Rng(hashText(cast.place ?? bg) + 3), -1, 0, 60);
      // At a ghat temple the cliff stands back, and the temple has the shelf of ground before it.
      const shrine = /temple/i.test(cast.place ?? '');
      b.addBuilt(cliff.build(), new THREE.Matrix4().makeRotationY(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(-36, 0, shrine ? -17.5 : -9)));
      if (shrine) {
        hillTemple(b, glow, TEMPLE.x, TEMPLE.z, TEMPLE.ry, TEMPLE.s);
        if (dark) this.lamp(5.4, 2.6, -9.2, '#ffb45a', 6);
        // A low wall of black stone round the yard, open in front of the steps.
        b.surface = Surf.Rock;
        for (const [x0, x1] of [[-3.6, 2.6], [8.8, 15]] as const) for (let x = x0; x < x1; x += 0.62) b.box(0.6, 0.55 + ((x * 7) % 3) * 0.03, 0.42, x + 0.31, 0.27, -8.9 + Math.sin(x * 9) * 0.03, Math.floor(x * 5) % 2 ? '#6e675c' : '#7d7568');
        b.surface = Surf.Generic;
        templeStop(kit);
      }
      b.surface = Surf.Rock;
      for (let i = 0; i < 9; i++) if (!shrine || i < 4) b.blob(0.6 + (i % 3) * 0.35, -26 + i * 6.3, 0.4, -8.6 - (i % 2) * 0.4, i % 2 ? '#7a7060' : '#5e5648', 0.6);
      b.surface = Surf.Generic;
      if (byFalls(cast.place)) {
        // The viewpoint by the falls: water over the cliff behind the family, into a pool by the road.
        b.surface = Surf.Rock;
        for (const [x, w] of STAGE_FALLS) wetRock(b, x, w, 13, -8.75);
        for (let i = 0; i < 8; i++) b.rock(0.3 + (i % 3) * 0.12, 1.8 + i * 1.25, 0.08, -6.75 + (i % 2) * 0.12, i % 2 ? '#5a5c56' : '#4e504a', 0.55, i);
        b.surface = Surf.Generic;
        const pool = new THREE.Mesh(waterStrip(1.6, 10.8, -8.6, -6.8, 0.05, '#3f6f7c', false), this.waterMat);
        pool.userData.backdrop = true;
        this.scene.add(pool);
        this.hasWater = true;
        this.falls = new Falls({ sheets: STAGE_FALLS, height: 13, throwOut: 0.9, rainbow: !dark });
        this.falls.mesh.position.set(0, 0, -8.55);
        this.scene.add(this.falls.mesh);
      } else if (!shrine) tree(8, -11, 1.1);
      tree(-11, shrine ? -13 : -10, 1.3);
      if (!this.company?.props?.includes('busYard')) tree(14, shrine ? -12.5 : -9);
    } else if (bg === 'pump') {
      // The canopy and its pump islands stand ahead of the SUV, with a lane's room in front of its bumper.
      // The concrete forecourt runs over the road here.
      b.surface = Surf.Concrete;
      b.box(17, 0.04, 7.9, 1.5, 0.012, -4, '#8f8b84');
      b.surface = Surf.Generic;
      b.box(16, 0.4, 7, 1.5, 4.6, -4, '#e8e4da');
      b.box(16, 0.6, 0.2, 1.5, 4.6, -0.5, '#2f8a4a');
      for (const x of [-4, 1.7, 7.4]) {
        b.cylinder(0.2, 4.4, x, 2.2, -4, '#cfcac0', 14);
        b.cylinder(0.215, 0.7, x, 0.4, -4, '#2f8a4a', 14);
      }
      // The same islands as the pump you search on foot, turned to run along the road.
      const island = new GeoBuilder();
      dispenserIsland(island, 0, 0, 0.5, 1.45);
      const pumps = island.build();
      for (const x of [-1.15, 4.55]) b.addBuilt(pumps, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, 0.02, -4));
      pumps.dispose();
      // The pump's kiosk and its shutter stand back beyond the road, clear of the SUV.
      b.box(6, 3, 4, -14, 1.5, -11.5, '#d8d0c0');
      b.box(6.4, 0.2, 4.6, -14, 3.1, -11.3, '#2f8a4a');
      b.box(2.4, 2.0, 0.06, -15, 1.0, -9.48, '#8a8f96');
      b.box(1.2, 1.0, 0.06, -12.2, 1.6, -9.48, '#7fa6bc');
      if (dark) for (const x of [-4, 2, 6]) glow.box(1.4, 0.06, 1.4, x, 4.38, -4, '#f4f8ff');
    } else if (bg === 'camp' || bg === 'dawn') {
      const camp: SetKit = { ...kit, rng: new Rng(hashText('camp') + 3), lamp: (x, y, z, col, power) => this.lamp(x, y, z, col, power, false), water: () => undefined };
      const set = cast.outside ? campGate(camp, this.mat, cast.place ?? 'The camp') : campYard(camp, this.mat, cast.company === 'tide');
      for (const o of set.add) this.scene.add(o);
      this.smoke = set.smoke;
      if (set.smoke) this.scene.add(set.smoke.points);
    } else if (bg === 'radio' || bg === 'night') {
      // A dark lay-by: a dead sodium lamp, one that still flickers, a wreck, a signboard.
      for (const x of [-9, 7]) {
        b.box(0.18, 6, 0.18, x, 3, 0.6, '#5a5e66');
        b.box(1.4, 0.12, 0.3, x - 0.6, 6, 0.6, '#5a5e66');
      }
      glow.box(0.5, 0.1, 0.25, 6.4, 5.92, 0.6, '#ffb36b');
      this.lamp(6.4, 5.6, 0.8, '#ffb36b', 30);
      this.park(b, glow, -16, -6.2, { ...randomWreck(new Rng(bg.length * 17 + 3), dark), yaw: -0.3, door: -1 }, 7);
      fireBarrel(-6.5, 2.6);
      // The highway board: what lies ahead, and how far.
      b.box(3.0, 1.62, 0.06, -5, 2.6, -9, '#17663a');
      for (const [i, [to, km]] of (AHEAD[(cast.place ?? '').split(',')[0]!] ?? [['MUMBAI', 120], ['PUNE', 90]] as const).entries()) signs.push({ title: `${to}   ${km}`, bg: '#17663a', fg: '#f4f6f2', w: 2.86, h: 0.715, x: -5, y: 2.96 - i * 0.74, z: -8.96 });
      for (const px of [-6.2, -3.8]) b.cylinder(0.06, 3.4, px, 1.7, -9.08, '#8a8f94', 10);
      tree(12, -10, 1.2);
      tree(-16, 7);
    } else {
      tree(-10, -10);
      tree(10, -10);
    }
    for (const name of this.company?.props ?? []) {
      STOP_PROPS[name]({
        ...kit, mat: this.mat, people: this.company?.people ?? {},
        add: (o) => this.scene.add(o),
        every: (f) => this.live.push(f),
        smoke: (from) => {
          this.smoke = new CampSmoke(from, dark);
          this.scene.add(this.smoke.points);
        },
        blaze: (x, z, h) => {
          this.flames.blaze(x, 0.1, z, h, 0.34);
          const f = new THREE.PointLight('#ff8a3a', 14, 14, 1.5);
          f.position.set(x, 1.5, z);
          this.scene.add(f);
          this.fires.push(f);
          this.halos.add(x, 1.0, z, 3, '#ff9a4a', 1);
        },
      });
    }
    if (bg !== 'ghat' && bg !== 'camp' && bg !== 'dawn' && !isVista(bg) && !isCheckpointSet(bg) && !isStorySet(bg)) this.dressRoadside(b, glow, signs, bg, dark, cast);
    // A milestone with the stop's name, on the verge to the right of the group.
    if (cast.place && bg !== 'camp' && bg !== 'dawn' && !isVista(bg)) {
      milestone(b, 9.2, 0.45);
      signs.push({ title: cast.place.toUpperCase(), bg: '#f2efe6', fg: '#1c2028', w: 0.62, h: 0.28, x: 9.2, y: 0.5, z: 0.60 });
    }
    if (region && region !== 'city' && FIELDS_BEHIND.has(bg)) stopFields(b, new Rng(hashText(cast.place ?? bg) + 9), region, tree);
    if (plants) {
      const standing = b.standing(-36, 36, -10, 13);
      const feet = footprints(cast);
      plants((x, z) => !standing(x, z) && feet.every(([fx, fz]) => Math.hypot(x - fx, z - fz) > 0.62));
    }
    this.add(b);
    this.add(glow, true);
    const sm = signMesh(signs);
    if (sm) this.scene.add(sm);
  }

  /**
   * What every roadside stop has, so no set is a bare plain: electricity poles and their wires
   * along the far side, cars left on the road, a shuttered roadside stall, a hoarding, scrub and
   * rubbish. Kept behind the road and off to the sides, so it fills the backgrounds of the
   * close shots without crowding the people.
   */
  private dressRoadside(b: GeoBuilder, glow: GeoBuilder, signs: SignReq[], bg: SceneBg, dark: boolean, cast: StageCast): void {
    // Seeded by the place, so two dhabas on different roads are not the same dhaba.
    const rng = new Rng(hashText(cast.place ?? bg) * 131 + 7);
    const region = cast.region;
    // Poles every 14 m on the far verge, wires between them.
    poles(b, -9.5);
    // Cars left on the road where they stopped, doors open to the middle of it, wheels off the kerb.
    for (const [x, z, side] of [[14, -3.35, 1], [-22, -5.2, -1], [26, -5.6, 1]] as Array<[number, number, number]>) {
      this.park(b, glow, x, z, { ...randomWreck(rng, dark), yaw: side * 1.5 + rng.range(-0.25, 0.25) * (z > -4 ? 0.4 : 1), door: 1 }, rng.int(0, 1000));
    }
    // A shuttered stall on the far verge: tin roof, rolling shutter, a bench, crates.
    // (Beside the dhaba where there is one: it stands where the stall would.)
    const side = rng.chance(0.5);
    const sx = bg === 'road' ? -7.5 : side ? 9 : -2;
    const sz = -13;
    b.box(5, 2.8, 3, sx, 1.4, sz, '#b8a88a');
    b.box(5.6, 0.12, 3.8, sx, 2.9, sz + 0.3, '#7a8088', 0.12);
    b.box(4.2, 2.2, 0.06, sx, 1.15, sz + 1.53, '#8a8f96');
    for (let i = 0; i < 10; i++) b.box(4.2, 0.03, 0.07, sx, 0.2 + i * 0.21, sz + 1.56, '#6f747a');
    b.box(2, 0.08, 0.5, sx - 3.6, 0.45, sz + 1.2, '#6a4a2a');
    for (let i = 0; i < 3; i++) b.box(0.6, 0.4, 0.5, sx + 3.2 + (i % 2) * 0.3, 0.2 + Math.floor(i / 2) * 0.4, sz + 1.4, '#9a6a3a');
    // A weathered hoarding: the poster peeled half away.
    const hx = sx > 0 ? -13 : bg === 'road' ? 22 : 14;
    b.box(0.2, 5, 0.2, hx - 2.6, 2.5, -14, '#5a5e66');
    b.box(0.2, 5, 0.2, hx + 2.6, 2.5, -14, '#5a5e66');
    b.box(6.2, 3, 0.15, hx, 5.2, -14, '#c9c1ad');
    b.box(6.3, 0.08, 0.2, hx, 6.72, -14, '#5a5e66');
    b.box(6.3, 0.08, 0.2, hx, 3.68, -14, '#5a5e66');
    const ad = HOARDINGS[rng.int(0, HOARDINGS.length)]!;
    b.box(5.9, 1.2, 0.02, hx, 4.42, -13.91, ad.low);
    signs.push({ title: ad.title, sub: ad.sub, bg: ad.bg, fg: ad.fg, w: 5.9, h: 1.48, x: hx, y: 5.76, z: -13.905 });
    // Sun and rain have had the paper: strips hang off it and bare board shows through.
    for (const [px, py, pw, ph, a] of [[2.35, 4.35, 0.9, 1.25, 0.05], [1.62, 4.05, 0.5, 0.7, -0.12], [-2.6, 4.02, 0.55, 0.5, 0.2], [2.7, 5.9, 0.42, 1.1, 0.03]] as const) b.box(pw, ph, 0.012, hx + px, py, -13.88, px > 2.5 ? '#b3aa95' : '#c9c1ad', 0, 0, a);
    b.box(0.34, 1.1, 0.012, hx + 1.7, 3.35, -13.8, ad.low, 0.25, 0, 0.18);
    // Scrub along the verges, and rubbish blown against it.
    for (let i = 0; i < 16; i++) {
      const x = rng.range(-30, 30);
      const z = rng.chance(0.5) ? rng.range(-12, -8.5) : rng.range(6, 12);
      if (Math.abs(x - 1.5) < 6 && z > 0) continue;
      // Not on the dhaba's floor, nor where people walk round it.
      if (bg === 'road' && z < 0 && x > -3 && x < 11) continue;
      const dry = region === 'deccan';
      const col = dry ? (rng.chance(0.5) ? '#7a7040' : '#8a7a48') : rng.chance(0.5) ? '#4f6a34' : '#626a38';
      const r = rng.range(0.35, 0.7);
      b.surface = Surf.Leaf;
      b.puff(r, x, r * 0.45, z, col, 0.75, i);
      b.puff(r * 0.7, x + r * 0.7, r * 0.35, z + r * 0.2, col, 0.75, i + 40);
      b.puff(r * 0.6, x - r * 0.65, r * 0.3, z - r * 0.15, col, 0.7, i + 80);
      b.surface = Surf.Generic;
    }
    // The region's own trees along the far verge.
    for (const tx of [-24, 3.5, 21]) regionTree(b, rng, region, tx + rng.range(-1.5, 1.5), rng.range(-18, -16), rng.range(0.9, 1.15));
    for (let i = 0; i < 10; i++) b.box(rng.range(0.2, 0.5), 0.02, rng.range(0.2, 0.4), rng.range(-20, 20), 0.03, rng.range(-8.5, -0.6), ['#c8c4ba', '#5a7a9a', '#a89a7a'][i % 3]!, 0, rng.range(0, 3), 0);
    if (dark) glow.box(0.3, 0.12, 0.3, sx - 1.8, 2.6, sz + 1.6, '#ffb36b');
  }

  /**
   * The far distance: ranges of hills that fade into the haze, and the town or village before them
   * (see horizon.ts), so the set never ends in a flat colour.
   */
  private backdrop(bg: SceneBg, region: Region | undefined, L: (typeof LIGHT)[TimeOfDay], dark: boolean): void {
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    const far = this.scene.fog instanceof THREE.Fog ? this.scene.fog.far : 100;
    buildHorizon(b, glow, region, new THREE.Color(L.sky), far, dark, bg === 'ghat' || bg === 'ride', bg === 'beach' || bg === 'headland' || bg === 'villa');
    // Unlit, so they hold the fog's soft colour, but with the light baked in: tops a little brighter
    // and the sides facing away from the sun a little darker, so hills have form and buildings have
    // corners instead of reading as flat cut-outs.
    const geo = b.build();
    const nrm = geo.getAttribute('normal');
    const colr = geo.getAttribute('color');
    for (let i = 0; i < colr.count; i++) {
      const k = 0.9 + Math.max(0, nrm.getY(i)) * 0.14 + nrm.getX(i) * -0.07 + nrm.getZ(i) * 0.03;
      colr.setXYZ(i, Math.min(1, colr.getX(i) * k), Math.min(1, colr.getY(i) * k), Math.min(1, colr.getZ(i) * k));
    }
    const hills = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }));
    hills.userData.backdrop = true;
    this.scene.add(hills);
    if (dark && glow.partCounts().length) this.scene.add(new THREE.Mesh(glow.build(), this.glowMat));
  }

  private addMotes(dark: boolean): void {
    const n = 160;
    const base = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      base[i * 3] = (Math.random() - 0.5) * 22;
      base[i * 3 + 1] = Math.random() * 4.5;
      base[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    // Embers over the fires outside; indoors only dust in the lamplight, finer and paler.
    const dust = !!this.indoor;
    const m = softDots(new THREE.PointsMaterial({ color: dust ? '#d8d2c0' : dark ? '#ffb070' : '#fff4dc', size: dust ? 0.026 : dark ? 0.06 : 0.045, transparent: true, opacity: dust ? 0.35 : dark ? 0.8 : 0.5, depthWrite: false, blending: THREE.AdditiveBlending }), 1.6);
    this.motes = new THREE.Points(g, m);
    this.moteBase = base;
    this.scene.add(this.motes);
  }

  private centre(): THREE.Vector3 {
    const c = this.v.set(0, 0, 0);
    let n = 0;
    for (const a of this.actors) {
      if (a.who === 'crew') continue;
      c.x += a.mx;
      c.z += a.mz;
      n++;
    }
    return n ? c.multiplyScalar(1 / n) : c.set(1.5, 0, 2);
  }

  /** Where the line has the dog, if it says. */
  private dogMark(): Mark | null {
    return this.beat?.dog ?? this.dogHome;
  }

  private actor(who: Speaker): Actor | null {
    return this.actors.find((a) => a.who === who) ?? null;
  }

  /** Two people into each other's arms: half way each, or the child runs to the grown-up. Whoever stands close by makes room. */
  private meet(a: Actor, b: Actor): void {
    const [dx, dz] = [b.tx - a.tx, b.tz - a.tz];
    const d = Math.hypot(dx, dz) || 1;
    const [ha, hb] = [a.fig.root.scale.x, b.fig.root.scale.x];
    const go = Math.max(0, d - StoryStage.hugGap(a, b));
    const ka = ha < hb - 0.2 ? 0.85 : ha > hb + 0.2 ? 0.15 : 0.5;
    a.tx += (dx / d) * go * ka;
    a.tz += (dz / d) * go * ka;
    b.tx -= (dx / d) * go * (1 - ka);
    b.tz -= (dz / d) * go * (1 - ka);
    // Anyone else close by stands back beside the grown-up, out of the picture's middle.
    let n = 0;
    for (const o of this.actors) {
      if (o === a || o === b || o.who === 'crew' || o.mark || Math.hypot(o.mx - a.tx, o.mz - a.tz) > 2.4) continue;
      const [g, s] = hb > ha ? [b, 1] : [a, -1];
      const away = 1.25 + n++ * 0.8;
      o.tx = g.tx + (dx / d) * s * away - Math.abs(dz / d) * 0.35;
      o.tz = g.tz + (dz / d) * s * away - Math.abs(dx / d) * 0.35;
    }
  }

  /**
   * Swings the camera round its subject until nobody else stands behind or in front of them, as an
   * operator would step to the side: the smallest swing that gives a clean picture wins.
   */
  private clearShot(subjects: Actor[], x0: number, x1: number, pair = 0): void {
    const pivot = this.lookAt;
    const turn = (v: THREE.Vector3, a: number): THREE.Vector3 => v.clone().sub(pivot).applyAxisAngle(UP, a).add(pivot);
    let best = Infinity;
    let pick = 0;
    for (const a of [0, 0.22, -0.22, 0.42, -0.42, 0.62, -0.62, 0.85, -0.85]) {
      const cam = turn(this.camTo, a);
      let cost = Math.abs(a) * 0.6 + (cam.x < x0 || cam.x > x1 ? 3 : 0);
      for (const s of subjects) {
        const [lx, lz] = [s.tx - cam.x, s.tz - cam.z];
        const l = Math.hypot(lx, lz) || 1;
        for (const o of this.actors) {
          if (subjects.includes(o) || !this.here(o)) continue;
          const [ox, oz] = [o.tx - cam.x, o.tz - cam.z];
          const along = (ox * lx + oz * lz) / l;
          if (along < 0.2) continue;
          // How far apart they look, at the subject's distance.
          const off = (Math.abs(ox * lz - oz * lx) / l) * (l / along);
          cost += Math.max(0, 1 - off / 0.62) * 2;
        }
      }
      // And the two of them side by side, not one behind the other.
      if (subjects.length === 2) {
        const [p, q] = subjects as [Actor, Actor];
        const [dx, dz] = [q.tx - p.tx, q.tz - p.tz];
        const [vx, vz] = [pivot.x - cam.x, pivot.z - cam.z];
        cost += (Math.abs(dx * vx + dz * vz) / ((Math.hypot(dx, dz) || 1) * (Math.hypot(vx, vz) || 1))) * pair;
      }
      if (cost < best - 1e-6) [best, pick] = [cost, a];
    }
    if (!pick) return;
    this.camFrom.copy(turn(this.camFrom, pick));
    this.camTo.copy(turn(this.camTo, pick));
  }

  /**
   * No two lines are shot alike: closer or further off, from a child's height or from above the
   * shoulder, drifting sideways as well as in, and whoever talks stands to one side of the picture,
   * looking into the rest of it, instead of dead in the middle.
   */
  private operator(sp: Actor, other: Actor, shot: Shot): void {
    const r = (n: number): number => hash01(this.lineN * 1.7 + n, n * 5.3 + this.actors.length);
    const at = this.lookAt;
    const out = this.camTo.clone().sub(at).setY(0).normalize();
    const right = new THREE.Vector3(out.z, 0, -out.x);
    const far = shot === 'close' ? 0.88 + r(1) * 0.5 : 0.9 + r(1) * 0.25;
    const turn = (r(2) - 0.5) * (shot === 'close' ? 0.6 : 0.45);
    const rise = r(3) < 0.3 ? -0.42 : r(3) > 0.8 ? 0.4 : (r(3) - 0.55) * 0.4;
    const slide = (r(4) < 0.5 ? -1 : 1) * (0.18 + r(5) * 0.3);
    for (const v of [this.camFrom, this.camTo]) {
      v.sub(at).multiplyScalar(far).applyAxisAngle(UP, turn).add(at);
      v.y += rise;
    }
    this.camFrom.addScaledVector(right, slide);
    if (shot !== 'close') return;
    // Room on the side they are looking to.
    const to = Math.sign((other.tx - sp.tx) * right.x + (other.tz - sp.tz) * right.z) || 1;
    const aside = to * (this.portrait ? 0.1 : 0.34 + r(6) * 0.16) * far;
    for (const v of [at, this.camFrom, this.camTo]) v.addScaledVector(right, aside);
  }

  /**
   * Nobody is left cut in half by the edge of the picture: whoever would show as an arm or half a
   * back steps out of the shot. `keep` are the ones it is about.
   */
  private trimEdges(keep: ReadonlyArray<Actor | null>): void {
    const cam = this.camera;
    cam.position.copy(this.camTo);
    cam.lookAt(this.lookAt);
    cam.updateMatrixWorld();
    const half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect;
    const at = new THREE.Vector3();
    for (const a of this.actors) {
      if (keep.includes(a) || (a.extra && Math.hypot(a.tx - this.camTo.x, a.tz - this.camTo.z) > 5.5) || (this.radioUp && a.who === 'raj') || !a.fig.root.visible) continue;
      at.set(a.tx, 1.1, a.tz).applyMatrix4(cam.matrixWorldInverse);
      const wide = Math.max(0.05, -at.z) * half;
      const body = 0.4 * (a.fig.look.height ?? 1);
      const shown = Math.min(wide, at.x + body) - Math.max(-wide, at.x - body);
      if (at.z > -0.3 || shown < body * 2 * 0.94) a.fig.root.visible = false;
    }
  }

  /**
   * No head is cut off by the bar along the top: the camera backs off a little and tilts up until
   * everyone whose body is in the picture has their face in it too.
   */
  private headroom(): void {
    const cam = this.camera;
    const top = this.portrait ? 0.9 : 0.84;
    const p = new THREE.Vector3();
    const over = (at: THREE.Vector3): number => {
      cam.position.copy(at);
      cam.lookAt(this.lookAt);
      cam.updateMatrixWorld();
      let most = 0;
      for (const a of this.actors) {
        const kneels = a.hold === 'kneel' || (this.act === 'kneel' && a === this.actBy);
        if (!a.fig.root.visible || a.mark?.from || (a.hold && IN_BED.has(a.hold))) continue;
        a.fig.head.updateWorldMatrix(true, false);
        const s = a.fig.root.scale.x;
        p.set(0, 0.27, 0).applyMatrix4(a.fig.head.matrixWorld);
        if (kneels) p.y -= 0.42 * s;
        const d = p.distanceTo(at);
        if (d > 11) continue;
        const z = p.clone().applyMatrix4(cam.matrixWorldInverse).z;
        p.project(cam);
        // Someone right beside the lens, or out at the side, is not who the picture is of.
        if (z > -0.9 || Math.abs(p.x) > 1 || p.y - top > 1.1) continue;
        most = Math.max(most, p.y - top);
      }
      return most;
    };
    for (let i = 0; i < 4; i++) {
      const e = Math.max(over(this.camFrom), over(this.camTo));
      if (e < 0.01) return;
      const far = this.camTo.distanceTo(this.lookAt);
      if (i < 2 && !this.indoor) for (const v of [this.camFrom, this.camTo]) v.sub(this.lookAt).multiplyScalar(1 + Math.min(0.14, e * 0.3)).add(this.lookAt);
      this.lookAt.y += e * 0.8 * far * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    }
  }

  /** A new line: who says it, how it feels, and the shot it gets. */
  speak(who: Speaker, mood: Mood, shot: Shot, act?: Act, text = '', beat?: BeatName, name = ''): void {
    this.speaker = who;
    this.lineI++;
    if (this.ride) {
      [this.mood, this.lineT, this.beatName, this.beat] = [mood, 0, beat ?? null, beat ? BEATS[beat] : null];
      const v = (this.portrait ? this.beat?.tall : undefined) ?? this.beat?.view ?? this.ride.view(who, this.portrait);
      this.camFrom.set(...v.from);
      this.camTo.set(...v.to);
      this.lookAt.set(...v.look);
      this.shift(0);
      this.ride.line(who, beat ?? null, (w) => faceFor(w, who, mood, text));
      return;
    }
    this.place(beat ?? null);
    // One of the others at this stop can have a line of their own.
    const sp = (who === 'survivor' ? this.actors.find((a) => a.extra === name) : null) ?? this.actor(who);
    this.talker = sp;
    this.mood = mood;
    this.lineT = 0;
    this.lineN++;
    this.sayFor = THREE.MathUtils.clamp(0.8 + text.length / 16, 1.8, 7);
    this.fitDue = true;
    // Listeners settle into a way of standing and mostly keep it for a few lines.
    for (const [i, a] of this.actors.entries()) {
      if (a.stance === undefined || hash01(this.lineN, i) < 0.35 || (mood !== 'calm' && mood !== 'warm')) {
        const L = a.fig.look;
        const child = (L.height ?? 1) < 0.8;
        a.stance = stanceFor(mood, hash01(i * 3.1, this.lineN * 0.7), child, !child && sexOf(L) === 'm');
      }
    }
    {
      const by = sp;
      const pair = this.beat?.hug?.map((n) => this.actors.find((a) => a.extra === n || a.who === n) ?? null);
      this.act = pair?.[1] ? 'hug' : by ? act ?? null : null;
      this.actBy = pair?.[1] ? pair[0]! : this.act ? by : null;
      // A hug: the nearest grown-up or child close by hugs back.
      let near: Actor | null = pair?.[1] ?? null;
      if (this.act === 'hug' && by && !near) {
        let best = Infinity;
        for (const a of this.actors) {
          if (a === by || a.who === 'crew' || !this.here(a)) continue;
          const d = Math.hypot(a.mx - by.mx, a.mz - by.mz);
          if (d < best) [best, near] = [d, a];
        }
      }
      this.actWith = near;
      for (const a of this.actors) [a.tx, a.tz] = a.mark ? a.mark.at : [a.mx, a.mz];
      if (this.actBy && near) this.meet(this.actBy, near);
      // A new line is a new shot: whoever has moved for it is there when it cuts, not sliding over.
      for (const a of this.actors) if (Number.isNaN(a.walk) && !(near && (a === this.actBy || a === near) && !a.mark?.from)) [a.x, a.z] = a.mark?.from ?? [a.tx, a.tz];
      // Anyone still waiting off the set walks in when they first speak (or are told to).
      for (const a of this.actors) if (a.walk === -1 && a === by) {
        a.walk = 0;
        a.fig.root.visible = true;
      }
    }
    for (const a of this.actors) a.fig.setExpression(faceFor(a.extra && a === sp ? 'survivor' : a.who, who, mood, text));
    if (who === 'sheru') this.dogBark = 0.6;
    // Eye height from the figure itself: hips, torso and neck, scaled by the figure's height.
    const head = (a: Actor): THREE.Vector3 => {
      const tall = a.fig.look.height ?? 1;
      return new THREE.Vector3(a.tx, a.hold === 'sit' ? a.y + 0.88 * tall : a.y + 1.72 * tall, a.tz);
    };
    const c = this.centre().clone();
    const groupHead = new THREE.Vector3(c.x, 1.3, c.z);
    // The listener: whoever else stands nearest the open side, so the camera behind them stays clear of the SUV.
    let other: Actor | null = null;
    for (const a of this.actors) if (a !== sp && a.who !== 'crew' && this.here(a) && (!other || a.tz > other.tz)) other = a;
    const wideBack = this.portrait ? 1.35 : 1;
    // The dialogue box covers the lower third, so faces sit high in the frame: aim a little below them.
    const low = (v: THREE.Vector3, d: number): THREE.Vector3 => v.clone().setY(v.y - d);
    this.radioUp = shot === 'radio' || who === 'kavita' || who === 'alert';
    if (this.radio) this.radio.visible = this.radioUp;
    const view = this.beat?.view;
    if (this.radioUp || (!sp && who !== 'sheru' && shot !== 'wide')) {
      // The radio is talking: Raj holds it up and the family crowd in to listen. The camera is on
      // their faces, not on the car.
      const raj = this.actor('raj')!;
      const rh = head(raj);
      const tv = this.actor('tanvi');
      const mid = tv ? rh.clone().lerp(head(tv), 0.4) : rh;
      const front = new THREE.Vector3(c.x + 2.5, 0, c.z + 8).sub(mid).setY(0).normalize();
      this.lookAt.copy(low(mid, 0.3));
      this.camFrom.copy(mid).addScaledVector(front, 3.6 * wideBack).setY(mid.y + 0.2);
      this.camTo.copy(mid).addScaledVector(front, 3.0 * wideBack).setY(mid.y + 0.1);
    } else if (shot === 'wide' || !sp || !other) {
      this.lookAt.copy(groupHead).add(new THREE.Vector3(-0.6, -0.9, -0.8));
      // A room is small: the camera stays inside it, lower, under the ceiling.
      const k = this.indoor ? (this.indoor === 'basement' || this.indoor === 'workshop' ? 0.76 : 0.64) : 1;
      this.camFrom.set(c.x + 3.5 * wideBack * k, this.indoor ? 2.2 : 3.0, c.z + 9.5 * wideBack * k);
      this.camTo.set(c.x + 3.0 * wideBack * k, this.indoor ? 2.0 : 2.7, c.z + 8.4 * wideBack * k);
      // An upright phone sees a narrow slice: look from the other side, so the place itself (it stands
      // behind the people and to the right) is in the picture and not off the edge of it.
      if (this.portrait && !this.indoor) {
        this.camFrom.x = c.x - 1.6;
        this.camTo.x = c.x - 1.1;
        this.lookAt.x = c.x + 0.35;
      }
    } else {
      const ph = head(sp);
      const oh = head(other);
      const toOther = oh.clone().sub(ph).setY(0).normalize();
      const audience = new THREE.Vector3(c.x + 2.5, ph.y, c.z + 8).sub(ph).setY(0).normalize();
      const side = new THREE.Vector3(-toOther.z, 0, toOther.x);
      if (side.z < 0) side.multiplyScalar(-1);
      // No shoulder to look over from the open side when the listener stands behind the speaker.
      if (shot === 'ots' && oh.z + 0.3 < ph.z) shot = 'close';
      if (shot === 'close') {
        // From in front of the speaker, between the listener and the open side.
        const front = audience.clone().multiplyScalar(0.7).addScaledVector(toOther, 0.3).normalize();
        this.lookAt.copy(low(ph, 0.22));
        this.camFrom.copy(ph).addScaledVector(front, 2.9).setY(ph.y + 0.05);
        this.camTo.copy(ph).addScaledVector(front, 2.35).setY(ph.y);
      } else if (shot === 'ots') {
        // Behind the listener's shoulder, the speaker beyond.
        const back = oh.clone().sub(ph).setY(0).normalize();
        this.lookAt.copy(low(ph, 0.25));
        this.camFrom.copy(oh).addScaledVector(back, 2.0).addScaledVector(side, 0.55).setY(oh.y + 0.45);
        this.camTo.copy(oh).addScaledVector(back, 1.6).addScaledVector(side, 0.5).setY(oh.y + 0.4);
      } else {
        const mid = ph.clone().lerp(oh, 0.5);
        this.lookAt.copy(low(mid, 0.4));
        // Two in each other's arms take less room than two talking.
        const near = act === 'hug' ? 0.7 : 0.92;
        this.camFrom.copy(mid).addScaledVector(side, 5.6 * near * wideBack).setY(mid.y + 0.5 * near);
        this.camTo.copy(mid).addScaledVector(side, 4.8 * near * wideBack).setY(mid.y + 0.4 * near);
      }
    }
    if (sp && other && (shot === 'close' || shot === 'two') && !this.radioUp && !view && act !== 'hug') this.operator(sp, other, shot);
    if (sp && other && shot !== 'wide' && !this.radioUp && !view) {
      const [x0, x1] = this.indoor ? ROOM_X[this.indoor] : [-Infinity, Infinity];
      this.clearShot(shot === 'close' ? [sp] : [sp, other], x0, x1, shot === 'two' ? (act === 'hug' ? 2.4 : 0.8) : 0);
    }
    if (this.dog) {
      const m = this.dogMark();
      const [x, z] = m?.from ?? m?.at ?? MARK.dog!;
      this.dog.root.visible = this.beat?.dog !== null;
      this.dog.root.position.set(x, m?.y ?? this.floorAt(z), z);
    }
    if (who === 'sheru' && this.dog) {
      const d = this.dog.root.position;
      this.lookAt.set(d.x, 0.5, d.z);
      this.camFrom.set(d.x + 1.6, 0.9, d.z + 2.6);
      this.camTo.set(d.x + 1.3, 0.8, d.z + 2.1);
    }
    // Like a film set: anyone standing between the camera and the subject steps out of shot.
    const camEnd = this.camTo;
    const seg = this.lookAt.clone().sub(camEnd);
    const len = seg.length();
    seg.normalize();
    for (const a of this.actors) {
      if (shot === 'wide') {
        a.fig.root.visible = true;
        continue;
      }
      const p = new THREE.Vector3(a.tx, 1.0, a.tz).sub(camEnd);
      const along = p.dot(seg);
      const off = p.clone().addScaledVector(seg, -along).setY(0).length();
      a.fig.root.visible = !(a !== sp && a !== other && along > 0 && along < len - 0.4 && off < 0.55) && !(shot !== 'two' && along < 0.3 && off < 1);
    }
    if (shot === 'close' || shot === 'radio') for (const a of this.actors) if (a !== sp && a.fig.root.visible) {
      const p = new THREE.Vector3(a.tx, 1.0, a.tz).sub(camEnd);
      const along = p.dot(seg);
      const off = p.clone().addScaledVector(seg, -along).setY(0).length();
      if (along > 0 && along < len - 0.3 && off < 0.6) a.fig.root.visible = false;
    }
    if (shot !== 'wide') this.trimEdges(shot === 'close' || shot === 'radio' ? [sp] : [sp, other]);
    // The lookout's railing is part of the picture from well behind it, and in the way from up close.
    if (this.rail) this.rail.visible = Math.min(this.camFrom.z, this.camTo.z) > 8.4 || Math.max(this.camFrom.z, this.camTo.z) < 5.1;
    if (view) this.film(this.beat!);
    // Less for a beat's own view, and for a child with grown-ups' heads above hers.
    this.shift(view || (shot === 'wide' && !this.radioUp) || (sp?.fig.look.height ?? 1) < 0.8 ? 0.5 : 0.8);
    // Everyone turns to the speaker.
    const rajA = this.actor('raj');
    const target = sp ? new THREE.Vector3(sp.tx, 0, sp.tz) : who === 'sheru' && this.dog ? this.dog.root.position.clone() : this.radioUp && rajA ? new THREE.Vector3(rajA.tx, 0, rajA.tz) : null;
    for (const a of this.actors) {
      // Whoever has a place of their own at this stop, or on this line, faces the way it says.
      const own = a.mark ?? a.home;
      if (own) {
        a.face = a.mark?.from ? Math.atan2(a.tx - a.x, a.tz - a.z) : own.face;
        // One of the others who has the line turns from what they were at.
        if (a === sp && a.extra && !a.mark && other && own.hold !== 'sit') a.face = Math.atan2(other.tx - a.tx, other.tz - a.tz);
        if (a.mark) a.fig.root.rotation.y = a.face;
      } else if (target && a !== sp) a.face = Math.atan2(target.x - a.tx, target.z - a.tz);
      else if (a === sp) {
        // The speaker talks to the listener, turned a little toward the camera.
        const lx = other ? other.tx - a.tx : c.x - a.tx;
        const lz = other ? other.tz - a.tz : c.z - a.tz;
        const ll = Math.hypot(lx, lz) || 1;
        const cx = camEnd.x - a.tx;
        const cz = camEnd.z - a.tz;
        const cl = Math.hypot(cx, cz) || 1;
        a.face = Math.atan2((lx / ll) * 0.55 + (cx / cl) * 0.45, (lz / ll) * 0.55 + (cz / cl) * 0.45);
      }
    }
    // Nobody waiting off the set shows up early, and whoever has not arrived yet is not filmed.
    for (const a of this.actors) if (!this.here(a)) a.fig.root.visible = false;
  }

  /** Whether somebody is at the stop on this line at all. */
  private here(a: Actor): boolean {
    return (a.walk !== -1 || !!a.mark) && (a.mark === undefined ? a.home : a.mark) !== null && (a.since ?? 0) <= this.lineI;
  }

  /** Puts people where the line's beat has them, before the shot is found. */
  private place(name: BeatName | null): void {
    const beat: Beat | null = name ? BEATS[name] : null;
    this.beat = beat;
    this.beatName = name;
    for (const a of this.actors) {
      const o = a.extra ? beat?.others?.[a.extra] : undefined;
      const m = !beat ? undefined : a.extra ? (o === 'come' ? a.own : o) : a.who === 'crew' ? beat.crew : beat[a.who as 'raj' | 'tanvi' | 'lara' | 'survivor'];
      a.mark = m;
      if (m !== undefined && beat!.keep) {
        a.home = m;
        if (m) [a.mx, a.mz] = m.at;
      }
      // Filmed before their first word, so there is no walking on for it any more.
      if (m && a.walk === -1) a.walk = Number.NaN;
      const own = m ?? a.home;
      a.y = own?.y ?? this.floorAt(own?.at[1] ?? a.mz);
      a.ownY = own?.y !== undefined;
      a.seat = own?.floor;
      a.hold = own?.hold;
      if (own) a.stance = 'none';
      else if (a.stance === 'none') a.stance = undefined;
    }
    if (this.parked && (beat?.doors || !beat?.keep)) {
      const open = beat?.doors ?? this.doorsKept;
      for (const who of ['raj', 'tanvi', 'lara', 'sheru'] as const) this.parked.setDoor(SEATS[who], open.includes(who) ? 1 : 0);
      if (beat?.keep) this.doorsKept = open;
    }
    // He is where he ran to by then.
    if (beat?.keep && beat.dog !== undefined) this.dogHome = beat.dog && { ...beat.dog, from: undefined };
  }

  /** The camera where the beat has it. */
  private film(beat: Beat): void {
    const v = (this.portrait ? beat.tall : undefined) ?? beat.view!;
    this.camFrom.set(...v.from);
    this.camTo.set(...v.to);
    this.lookAt.set(...v.look);
    this.radioUp = !!beat.radio;
    if (this.radio) this.radio.visible = this.radioUp;
    for (const a of this.actors) a.fig.root.visible = true;
    // With the lamp off the room has only the window and the phone.
    if (this.bedroom) {
      this.bedroom.set(beat);
      this.hemi!.intensity = this.roomLight.hemi * (beat.lamp ? 1 : 0.6);
      this.sun!.intensity = this.roomLight.key * (beat.lamp ? 1 : 0.3);
    }
  }

  /**
   * The line's action, layered over the pose. Each eases in over the first half second of the line
   * and holds while it lasts: arms round the other person, down on one knee to a child's height,
   * an arm out at something, a start backwards with the hands up, or a wave overhead.
   */
  private doAct(a: Actor, act: Act, t: number): void {
    const f = a.fig;
    const k = Math.min(1, this.lineT * 2.2);
    const e = k * k * (3 - 2 * k);
    switch (act) {
      case 'hug':
        this.hug(a, a === this.actBy ? this.actWith : this.actBy, e);
        break;
      case 'kneel':
        f.hips.position.y -= 0.42 * e;
        f.legL.rotation.x = -1.45 * e;
        f.shinL.rotation.x = 1.45 * e;
        f.legR.rotation.x = 0.12 * e;
        f.shinR.rotation.x = 1.55 * e;
        f.torso.rotation.x += 0.18 * e;
        f.hand('R', KNEEL_REACH, e, [0.1, 0.12, 0.2]);
        break;
      case 'point':
        f.torso.rotation.y += 0.12 * e;
        f.head.rotation.y -= 0.05 * e;
        f.hand('R', POINT, e, [0.55, 0.02, 0.92]);
        break;
      case 'flinch': {
        // A sharp start that settles into a guard.
        const jolt = Math.exp(-this.lineT * 4) * Math.min(1, this.lineT * 12);
        f.torso.rotation.x -= 0.22 * jolt + 0.08 * e;
        f.hand('L', guardHand(-1), e, [0.1, 0.12, 0.18]);
        f.hand('R', guardHand(1), e, [0.1, 0.12, 0.18]);
        f.head.rotation.x -= 0.15 * jolt;
        break;
      }
      case 'wave':
        f.hand('R', waveHand(Math.sin(t * 7)), e, [0.1, 0.06, 0.1]);
        break;
    }
  }

  /** How far apart two people stand in a hug: chest to chest, or a child's face at a grown-up's waist. */
  private static hugGap(a: Actor, b: Actor): number {
    const deep = (x: Actor): number => (x.fig.torso.position.z + x.fig.trunk.front(0, 0.2)) * x.fig.root.scale.x;
    return deep(a) + deep(b) + (Math.abs(a.fig.root.scale.x - b.fig.root.scale.x) > 0.2 ? 0.05 : 0.02);
  }

  /** `a`'s arms go round `o`: hands on their real back; a child holds on round the waist. */
  private hug(a: Actor, o: Actor | null, e: number): void {
    if (!o) return;
    const f = a.fig;
    const g = o.fig;
    const [sa, so] = [f.root.scale.x, g.root.scale.x];
    // A place on the other one's trunk, in the world; and directions in their frame.
    const on = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y + g.torso.position.y, z + g.torso.position.z).multiplyScalar(so).applyEuler(g.root.rotation).add(g.root.position);
    const way = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyEuler(g.root.rotation);
    const child = sa < so - 0.2;
    const parent = sa > so + 0.2;
    f.torso.rotation.x += (parent ? 0.2 : child ? 0.03 : 0.07) * e;
    // They face each other, so this one's right hand is on the other's left side.
    for (const [side, s] of [['L', 1], ['R', -1]] as const) {
      if (child) {
        const y = -0.02;
        f.handOn(side, { at: on(s * (g.trunk.half(y) * 0.9), y, g.trunk.back(s * 0.11, y) + 0.03), fingers: way(-s * 0.6, 0.15, -0.8), palm: way(-s * 0.8, 0, 0.6), pole: way(s, -0.35, 0.2) }, e, [0.15, 0.2, 0.25]);
      } else if (parent && side === 'R') {
        // One hand on the back of the child's head, holding it close.
        f.handOn(side, { at: on(s * 0.035, g.head.position.y + 0.085, g.head.position.z - 0.125), fingers: way(-s * 0.55, -0.75, -0.1), palm: way(-s * 0.1, 0, 1), pole: way(s, 0.1, 0.5) }, e, [0.12, 0.2, 0.26]);
      } else {
        const y = parent ? 0.27 : s > 0 ? 0.3 : 0.17;
        f.handOn(side, { at: on(s * 0.045, y, g.trunk.back(s * 0.045, y) - 0.03), fingers: way(-s * 0.85, parent ? -0.45 : 0.25, 0), palm: way(0, 0, 1), pole: way(s, -0.25, 0.3) }, e, [0.12, 0.18, 0.24]);
      }
    }
    f.head.rotation.y = f.head.rotation.y * (1 - e) + (child ? 0.95 : 0) * e;
    f.head.rotation.z += (child ? 0 : 0.16) * e;
    f.head.rotation.x += (parent ? 0.36 : child ? 0.02 : 0.12) * e;
  }

  /** One frame. */
  draw(dt: number): void {
    if (!this.active) return;
    const was = this.gl.toneMappingExposure;
    this.t += dt;
    this.lineT += dt;
    if (this.indoor) wind.set(0, 0, 0);
    else wind.setPlace(this.air ? OUTSIDE[this.air].wind : 'highway');
    wind.update(dt);
    const t = this.t;
    // Push in over about six seconds, then hold.
    const k = 1 - Math.exp(-this.lineT / 3);
    this.camera.position.copy(this.camFrom).lerp(this.camTo, k);
    const tense = this.mood === 'tense';
    if (tense) {
      this.camera.position.x += Math.sin(t * 2.3) * 0.05 + Math.sin(t * 5.1) * 0.015;
      this.camera.position.y += Math.sin(t * 3.1 + 1) * 0.04;
    } else {
      this.camera.position.y += Math.sin(t * 0.7) * 0.02;
    }
    this.camera.lookAt(this.lookAt);
    // People: idle breathing, turn toward who is talking, the speaker gestures and their mouth moves.
    const talking = this.lineT < 0.4 + this.sayFor;
    for (const a of this.actors) {
      const f = a.fig;
      const cur = f.root.rotation.y;
      let d = a.face - cur;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      f.root.rotation.y = cur + d * Math.min(1, dt * 5);
      // Walking in from off the set to their mark; a hug draws the two together, then they step back.
      let stride = 0;
      let hurry = 0;
      if (a.walk >= 0) {
        a.walk += dt;
        const k = Math.min(1, a.walk / ENTER_TIME);
        const e = 1 - (1 - k) * (1 - k);
        a.x = a.mx + ENTER_FROM[0] * (1 - e);
        a.z = a.mz + ENTER_FROM[1] * (1 - e);
        stride = k < 1 ? 0.85 * (1 - k * k * 0.6) : 0;
        a.phase += dt * 7.5 * (stride > 0 ? 1 : 0);
        if (k < 1) f.root.rotation.y = Math.atan2(-ENTER_FROM[0], -ENTER_FROM[1]);
        else a.walk = Number.NaN;
      } else if (a.walk !== -1) {
        if (this.act === 'hug' && this.actBy && this.actWith && (a === this.actBy || a === this.actWith)) {
          const o = a === this.actBy ? this.actWith : this.actBy;
          a.face = Math.atan2(o.tx - a.tx, o.tz - a.tz);
        }
        a.x += (a.tx - a.x) * Math.min(1, dt * 4);
        a.z += (a.tz - a.z) * Math.min(1, dt * 4);
      }
      // Running in from further off, once or there and back.
      const run = a.mark?.from;
      let going = false;
      if (run) {
        const secs = a.mark!.secs ?? 2;
        const u = this.lineT / secs;
        const back = a.mark!.loop && u % 2 > 1;
        const k = a.mark!.loop ? (back ? 2 - (u % 2) : u % 2) : Math.min(1, u);
        going = a.mark!.loop || u < 1;
        const [x, z] = [run[0] + (a.tx - run[0]) * k, run[1] + (a.tz - run[1]) * k];
        if (going) {
          a.face = Math.atan2(a.tx - run[0], a.tz - run[1]) + (back ? Math.PI : 0);
          // As fast as the ground goes by: longer steps up to a run, then quicker ones.
          const v = Math.hypot(a.tx - run[0], a.tz - run[1]) / secs / f.root.scale.x;
          hurry = THREE.MathUtils.clamp((v - 1.9) / 1.8, 0, 1);
          stride = Math.min(0.92, 0.35 + v * 0.22);
          a.phase += (dt * v * Math.PI * 2) / (2.3 * stride * (1 + 0.35 * hurry));
        } else if (!(this.act === 'hug' && (a === this.actBy || a === this.actWith))) a.face = a.mark!.face;
        [a.x, a.z] = [x, z];
      }
      if (!a.ownY) a.y = this.floorAt(a.z);
      f.root.position.set(a.x, a.y, a.z);
      f.root.rotation.x = f.root.rotation.z = 0;
      if (this.bedroom) for (const foot of [f.footL, f.footR]) foot.scale.setScalar(1);
      f.pose({ phase: a.phase, stride, run: hurry, time: t + a.phase, slump: this.mood === 'sad' ? 0.6 : 0 });
      const speaking = a === this.talker;
      // Listeners' eyes go to whoever is talking; the speaker's wander as they think.
      const sp = speaking ? null : this.talker;
      const eyes = this.beat?.eyes;
      let turn = 0;
      let up = 0;
      if (eyes || sp) {
        const [ex, ez] = eyes ? [eyes[0], eyes[2]] : [sp!.x, sp!.z];
        if (eyes) up = Math.max(-0.6, Math.min(0.6, Math.atan2(eyes[1] - a.y - 1.6 * (f.look.height ?? 1), Math.hypot(ex - a.x, ez - a.z))));
        let rel = Math.atan2(ex - a.x, ez - a.z) - f.root.rotation.y;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        f.gaze = Math.max(-1, Math.min(1, -Math.sin(rel) * 2.2));
        // The head follows the eyes part of the way round.
        turn = Math.max(-0.75, Math.min(0.75, rel)) * 0.6;
      } else {
        f.gaze = Number.NaN;
      }
      a.look = (a.look ?? 0) + (turn - (a.look ?? 0)) * Math.min(1, dt * 3.5);
      f.head.rotation.y += a.look;
      f.head.rotation.x -= up * 0.8;
      // Listeners ease into their stance; whoever speaks, acts or hugs lets their arms go.
      const busy = (speaking && talking) || (this.act && (a === this.actBy || a === this.actWith)) || (this.radioUp && a.who === 'raj') || stride > 0;
      const sk = busy ? 0 : speaking ? 1 : Math.min(1, Math.max(0, this.lineT - 0.5) * 1.2);
      a.stanceK = (a.stanceK ?? 0) + (sk - (a.stanceK ?? 0)) * Math.min(1, dt * 3);
      f.emph = 0;
      let gest = 0;
      if (speaking && talking) {
        const s = speech(t, a.phase);
        [f.talk, f.emph] = [s.talk, s.emph];
        // Hands move in phrases: bigger when it is tense, gentler when sad.
        if (!(this.radioUp && a.who === 'raj')) gest = Math.min(1, this.lineT * 3) * (tense ? 1 : this.mood === 'sad' ? 0.45 : 0.75);
      } else {
        f.talk = 0;
        if (sp) f.listen(t, 1, a.phase);
      }
      a.gest = (a.gest ?? 0) + (gest - (a.gest ?? 0)) * Math.min(1, dt * 5);
      if (a.gest > 0.01) f.gesture(t, a.gest, a.phase);
      f.setGrip('both', 0);
      // After the per-frame resets above, so the stance holds both arms and the grip.
      if (a.stance) f.stance(a.stance, a.stanceK ?? 0);
      if (stride === 0 && (a.hold ?? 'stand') === 'stand' && !this.act) f.lounge(hash01(this.actors.indexOf(a), 3.3) < 0.5 ? 1 : -1, Math.min(1, this.lineT * 1.5) * (tense ? 0.4 : 1));
      if (this.act && (a === this.actBy || (this.act === 'hug' && a === this.actWith))) this.doAct(a, this.act, t);
      // Raj holds the radio up by his face, leaning in to hear it.
      if (this.radioUp && a.who === 'raj') {
        const g = Math.min(1, this.lineT * 2.5);
        f.hand('R', RADIO, g * g * (3 - 2 * g), [0.75, 0.7, 0.78]);
        f.head.rotation.z -= 0.1 * g;
        f.head.rotation.x += 0.06 * g;
      }
      // What they are at: an act over the pose, a hold of their own, or whatever is in their hand.
      const hold = a.hold ?? 'stand';
      const has = a.hand?.kind;
      const gun = has && LONG.has(has) ? a.hand!.mesh : null;
      const hugs = this.act === 'hug' && (a === this.actBy || a === this.actWith);
      if (hold === 'kneel') this.doAct(a, 'kneel', t);
      else if (IN_BED.has(hold)) holdInBed(f, hold as BedHold, a.x, a.z, a.mark!.face, this.lineT, this.actors.find((o) => o.who === 'raj' && o !== a)?.fig);
      else if (hold !== 'stand' && !(going && hold !== 'cheer' && hold !== 'wave')) strike(f, hold, a.y, a.seat ?? 0, has, gun, t, this.lineT, a.phase0);
      else if (a.hand && !hugs) stand(f, a.hand.kind, gun, a.phase0);
      a.hand?.update(t);
    }
    if (this.dog) {
      this.dogBark = Math.max(0, this.dogBark - dt);
      // He sits by the family while they talk, and gets up to bark.
      const dm = this.dogMark();
      const u = dm?.from ? this.lineT / (dm.secs ?? 2) : 1;
      const runs = !!dm?.from && (dm.loop || u < 1);
      this.dogSit += ((this.dogBark > 0 || dm?.from ? 0 : 1) - this.dogSit) * Math.min(1, dt * 11);
      const p = this.dog.root.position;
      if (dm?.from) {
        const back = dm.loop && u % 2 > 1;
        const k = dm.loop ? (back ? 2 - (u % 2) : u % 2) : Math.min(1, u);
        p.x = dm.from[0] + (dm.at[0] - dm.from[0]) * k;
        p.z = dm.from[1] + (dm.at[1] - dm.from[1]) * k;
        if (dm.y === undefined) p.y = this.floorAt(p.z);
        this.dogPhase += runs ? dt * 11 : 0;
      }
      const lies = dm?.hold === 'lie';
      this.dog.act({ phase: this.dogPhase, stride: runs ? 1 : 0, time: t, bark: this.dogBark > 0 ? 1 : 0, wag: lies ? 0.15 : this.mood === 'warm' ? 1.6 : 0.6, sit: lies ? 0 : this.dogSit, howl: this.beatName === 'bell' ? Math.max(0, Math.sin(Math.min(Math.PI, Math.max(0, this.lineT - 0.5) * 0.9))) : 0, lie: lies ? 1 : 0, chin: lies ? 0.75 + 0.25 * Math.sin(t * 0.8) : 0 });
      const raj = this.actor('raj')!;
      // He watches Raj; when the shot is his he is side-on to it, his face in the picture.
      let [fx, fz] = [raj.x - p.x, raj.z - p.z];
      if (this.speaker === 'sheru') {
        const l = Math.hypot(fx, fz) || 1;
        const [cx, cz] = [this.camTo.x - p.x, this.camTo.z - p.z];
        const cl = Math.hypot(cx, cz) || 1;
        [fx, fz] = [fx / l + (cx / cl) * 1.25, fz / l + (cz / cl) * 1.25];
      }
      if (dm?.from) [fx, fz] = [(dm.at[0] - dm.from[0]) * (dm.loop && u % 2 > 1 ? -1 : 1), (dm.at[1] - dm.from[1]) * (dm.loop && u % 2 > 1 ? -1 : 1)];
      else if (dm && this.speaker !== 'sheru') [fx, fz] = [Math.sin(dm.face), Math.cos(dm.face)];
      this.dog.root.rotation.y = Math.atan2(fx, fz);
    }
    if (this.fitDue) {
      this.fitDue = false;
      this.headroom();
      this.camera.position.copy(this.camFrom).lerp(this.camTo, k);
      this.camera.lookAt(this.lookAt);
    }
    this.bedroom?.update(this.lineT);
    this.ride?.update(dt, t, this.lineT);
    this.vista?.update(t, dt, this.camera);
    for (const f of this.live) f(t, this.lineT, this.beatName);
    crowdClock.value = t;
    this.smoke?.update(t, this.camera, this.gl.domElement.height);
    if (this.motes && this.moteBase) {
      const pos = this.motes.geometry.getAttribute('position') as THREE.BufferAttribute;
      const a = pos.array as Float32Array;
      const b0 = this.moteBase;
      for (let i = 0; i < a.length; i += 3) {
        const ph = i * 0.37;
        a[i] = b0[i]! + Math.sin(t * 0.3 + ph) * 0.6;
        a[i + 1] = (b0[i + 1]! + t * 0.08 + Math.sin(t * 0.7 + ph) * 0.15) % 4.5;
        a[i + 2] = b0[i + 2]! + Math.cos(t * 0.25 + ph) * 0.6;
      }
      pos.needsUpdate = true;
    }
    this.flames.update(t);
    for (const [i, f] of this.fires.entries()) f.intensity = 14 * (0.75 + Math.sin(t * 13 + i) * 0.12 + Math.sin(t * 29 + i * 3) * 0.1);
    // The working street lamp flickers.
    for (const [i, l] of this.lamps.entries()) {
      if (i === this.lamps.length - 1 && this.lamps.length > 0 && l.color.getHexString() === 'ffb36b') {
        const fl = Math.sin(t * 23) * Math.sin(t * 7.3) > 0.85 ? 0.25 : 1;
        l.intensity = 30 * fl;
      }
    }
    this.sky?.update(this.camera, t);
    this.halos.update(t);
    this.falls?.update(t);
    this.butterflies?.update(t, null);
    if (this.air) this.outdoors.update(dt, this.camera, 0, this.walkers());
    if (this.hasWater && this.sun && this.hemi) this.waterMat.sync(t, this.mirror, this.sun, this.hemi);
    if (this.warmNext) {
      this.warmNext = false;
      warmScene(this.gl, this.scene, this.camera);
    }
    clearBend();
    this.gl.toneMappingExposure = this.exposure;
    present(this.gl, this.scene, this.camera, this.indoor || this.vista ? 0 : this.camera.position.distanceTo(this.lookAt));
    this.gl.toneMappingExposure = was;
  }

  /** Everyone on their feet here, whom the pigeons mind. */
  private walkers(): Array<{ x: number; z: number }> {
    const out = this.actors.filter((a) => a.fig.root.visible).map((a) => a.fig.root.position);
    if (this.dog?.root.visible) out.push(this.dog.root.position);
    return out;
  }

  dispose(): void {
    // It outlives the set: the next one has its own leaves and birds in it.
    this.outdoors.root.removeFromParent();
    this.air = null;
    this.scene.traverse((o) => {
      // A light that cast shadows owns a shadow map on the GPU; a new set brings new lights.
      if ((o as THREE.Light).isLight) (o as THREE.Light).dispose();
      const m = o as THREE.Mesh;
      if (m.isMesh || (o as THREE.Points).isPoints) m.geometry.dispose();
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).skeleton.dispose();
      if (o === this.motes) (m.material as THREE.Material).dispose();
      else if (m.isMesh && m.material instanceof THREE.MeshBasicMaterial && m.material !== this.glowMat) {
        m.material.map?.dispose();
        m.material.dispose();
      }
      else if (m.isMesh && m.userData.ownsMaterial) {
        const mat = m.material as THREE.MeshLambertMaterial;
        mat.map?.dispose();
        mat.dispose();
      }
    });
    this.hasWater = false;
    this.rail = null;
    this.smoke?.dispose();
    this.smoke = null;
    // The traverse above freed their geometry and material; forget them.
    this.halos = new HaloLayer();
    this.flames = new FireLayer();
    this.sky = null;
    this.sun = null;
    this.hemi = null;
    this.falls = null;
    this.butterflies = null;
    this.motes = null;
    this.moteBase = null;
    this.radio = null;
    this.radioUp = false;
    this.fires = [];
    this.actors = [];
    this.dog = null;
    this.lamps = [];
    this.bedroom = null;
    this.ride = null;
    this.parked?.dispose();
    this.doorsKept = [];
    this.parked = null;
    this.vista?.dispose();
    this.vista = null;
    this.beat = null;
    this.active = false;
  }
}

/** A small stable number from a string, for seeding a set by its place. */
function hashText(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 100000;
}
