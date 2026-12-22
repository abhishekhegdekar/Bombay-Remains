import * as THREE from 'three';
import { present, shadowRes, shadowSoft } from './post';
import { clearBend } from './bend';
import { warmScene } from './warm';
import { Ragdoll, RagdollPool } from './ragdoll';

/** One zombie's figure, and its ragdoll while it's down. */
/** Tanvi or Lara as drawn: where they are, their walk, and how far into each way of holding the arms. */
interface Follower {
  fig: Figure;
  x: number;
  y: number;
  face: number;
  phase: number;
  stride: number;
  gap: number;
  turn: number;
  run: number;
  arms: { hold: number; clasp: number; hide: number; guard: number; point: number; pointA: number; shove: number };
}

interface ZombieSlot {
  fig: Figure;
  type: string;
  variant: number;
  puffed: boolean;
  rag: Ragdoll | null;
  /** Walk cycle, advanced by the ground it actually covers (so feet don't slide or tread air). */
  phase: number;
  /** 0 standing to 1 at its full walking speed, eased. */
  move: number;
  /** Where it was last frame, and the way it faces on screen (turns at a limited rate). */
  lx: number;
  ly: number;
  face: number;
  /** 0..1, eased: it has noticed Raj (snaps round on first sight, stays keen while it hunts). */
  alert: number;
  /** Turning rate (radians a second), eased. */
  turn: number;
}
import { CAMP_BACK_TENT_Y, CAMP_FIRES, ZOMBIES, type FootLevel, type FootWorld, type LootKind } from '../systems/foot';
import { GeoBuilder, setMesh } from './geo';
import { dispenserIsland, forecourtDetail } from './forecourt';
import { HaloLayer, SkyDome, skyFor } from './atmosphere';
import { FireLayer } from './fire';
import { edgeGreen, farRound } from './footAround';
import { addGrime } from './grime';
import { followShadow, seeStandIns } from './shadows';
import { leafy, noticeBoard, plasticChair, pot } from './society';
import { signMesh, type SignReq } from './checkpoints';
import { deadLift } from './indoorSets';
import { PAINTS, against, buildEntry, buildExit, buildExitLid, paintedWall, type Annex } from './footExits';
import { addSurfaces, Surf } from './surfaces';
import { dressWeapons, weaponModel } from './weapons';
import { armyTruck, campTent, car, playerVehicleGeo, stBus, twoWheeler, type TentStyle } from './props';
import { Rng } from '../core/rng';
import { waterStrip, WaterMaterial } from './water';
import { addHeroWindow, heroWindow } from './seeThrough';
import { Falls, wetRock } from './falls';
import { ghatCliff } from './terrain';
import { Butterflies, BUTTERFLIES } from './butterflies';
import { canopyTree, palm, shrub, verge } from './flora';
import { addBoat, konkanLook } from './boats';
import { BlobLayer, blobStrength } from './blobs';
import { addSteelGlint, glintUniforms } from './finish';
import { LightShafts, lampShaft, type ShaftSpec } from './shafts';
import { Companion } from '../systems/companion';
import { crossesBox, LeaveWalk, routeRound, type CarBox, type Point, type WayOut } from '../systems/leave';
import { boardPose, dogBoard, doorOpen, glowTexture, ParkedCar, SEATS, type Seat } from './boarding';
import { Sheru, type SheruZombie, type Smell } from '../systems/sheru';
import { Family, type FamilyCall, type Member } from '../systems/family';
import { ShoulderCam, type FootView } from './views';
import { CrowdBuilder, CrowdMode, crowdClock, crowdMesh, crowdRide } from './crowd';
import { Dog, Figure, LOOKS, bakeFigure, wornLook, seatFamily, zombieLook, zombiePose, type Look, type ZombieKind } from './rig';
import { guardHand, huddleHand, pointHand, shieldHand, shoveHand } from './stances';

const POPUPS = 6;

/** Light for the places explored by day: sky and fog, the sun, the sky light, and the exposure. */
/** The Igatpuri and Khandala falls: middle and width of each sheet of water. */
const FALL_SHEETS = [[-2.4, 1.5], [0.4, 2.6], [3.1, 1.1]] as const;
const DAY_LIGHT: Record<'dawn' | 'day' | 'dusk', { sky: string; hemi: string; ground: string; hemiI: number; sun: string; sunI: number; fogNear: number; exposure: number }> = {
  dawn: { sky: '#d8c0ae', hemi: '#ffe2c8', ground: '#5a4a3a', hemiI: 1.5, sun: '#ffc890', sunI: 1.9, fogNear: 20, exposure: 1.05 },
  day: { sky: '#b4cadc', hemi: '#eaf2ff', ground: '#6a5e48', hemiI: 1.7, sun: '#fff4e0', sunI: 2.4, fogNear: 26, exposure: 1.1 },
  dusk: { sky: '#c99a80', hemi: '#ffd0b0', ground: '#4a3a34', hemiI: 1.3, sun: '#ffa070', sunI: 1.8, fogNear: 20, exposure: 1.0 },
};
const SHELF_GOODS = ['#d8432f', '#f2c230', '#2e6fb7', '#3f9e5a', '#f07a1a', '#8b3fa8', '#e8e4da', '#c8281f', '#4fb0c6'];
const LOOT_COLOUR: Record<LootKind, string> = {
  scrap: '#9aa2aa', fuel: '#c8281f', med: '#f4f2ee', inhaler: '#2e6fb7', keys: '#ffc21a', tools: '#e0602a', part: '#3fd07a', jack: '#ffc21a',
  phone: '#4fb0c6', torch: '#f2c230', clue: '#e8dcc0', pistol: '#ff9a3a', ammo: '#d9a441',
};

/** The roadblock's street lamps: on poles over the shoulders, alternating sides. */
function ROADBLOCK_LAMPS(W: number): Array<[number, number, string, number]> {
  return [[-(W / 2 - 1.1), 5, '#fff1c4', 11], [W / 2 - 1.1, 15, '#ffd9a0', 10], [-(W / 2 - 1.1), 25, '#ffd9a0', 10]];
}

/**
 * A highway that jammed in a panic: lamp posts along the shoulders, skid marks where cars braked
 * and swerved, oil and broken glass under the wrecks, papers and cones scattered, a scooter dropped
 * on its side and the police barricades that failed, pushed aside. Decals only, so nothing here
 * changes where the player can walk.
 */
function roadblockDressing(
  b: GeoBuilder, g: GeoBuilder, W: number, D: number,
  wrecks: ReadonlyArray<{ x: number; y: number; hw: number; hh: number; kind: number }>,
  blocked: (x: number, y: number, r: number) => boolean,
): void {
  const h = (n: number): number => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const flat = (r: number, col: string, x: number, z: number, y: number, seg = 14): void =>
    b.add(new THREE.CircleGeometry(r, seg), col, x, y, z, -Math.PI / 2, 0, 0);
  // Lamp posts, an arm over the road, the lamp head with its lit underside.
  for (const [lx, ly] of ROADBLOCK_LAMPS(W)) {
    const s = Math.sign(lx);
    const z = -ly;
    b.box(0.16, 0.3, 0.16, s * (W / 2 + 0.75), 0.15, z, '#5a5e64');
    b.box(0.12, 3.7, 0.12, s * (W / 2 + 0.75), 1.85, z, '#4a4e54');
    b.box(1.9, 0.08, 0.08, s * (W / 2 - 0.15), 3.62, z, '#4a4e54');
    b.box(0.56, 0.12, 0.26, lx, 3.52, z, '#2a2c30');
    g.box(0.46, 0.02, 0.18, lx, 3.45, z, '#fff1c4');
  }
  // Skid marks: pairs of dark streaks, braking straight or swerving across a lane.
  for (let i = 0; i < 7; i++) {
    const x = -W / 2 + 2 + h(i) * (W - 4);
    const y = 7 + h(i + 20) * (D - 12);
    const r = (h(i + 40) - 0.5) * 0.9;
    const len = 3 + h(i + 60) * 4;
    for (const k of [-0.75, 0.75]) b.box(0.17, 0.016, len, x + k * Math.cos(r), 0.008, -y - k * Math.sin(r), '#232428', 0, r, 0);
  }
  // Under each wreck: a pool of oil, and glass from its windows glinting on the tarmac.
  wrecks.forEach((w, i) => {
    if (w.kind !== 4 && w.kind !== 10) return;
    const x = w.x - W / 2;
    flat(0.6 + h(i + 80) * 0.5, '#1b1c1f', x + (h(i + 90) - 0.5) * 0.8, -w.y + (h(i + 95) - 0.5) * w.hh, 0.014);
    // (Glass and loose papers are fine detail: left out on Low, where phones need the triangles.)
    if (GeoBuilder.facade && h(i + 100) < 0.55) {
      const gy = -w.y + (h(i + 110) < 0.5 ? -1 : 1) * (w.hh + 0.5);
      for (let k = 0; k < 9; k++) {
        b.box(0.05 + h(k + i * 9) * 0.05, 0.012, 0.03 + h(k + i * 9 + 3) * 0.04, x + (h(k * 3 + i) - 0.5) * 1.4, 0.012, gy + (h(k * 5 + i) - 0.5) * 0.8, k % 3 ? '#a9c4d0' : '#d8ecf4', 0, h(k + i) * 3, 0);
      }
    }
  });
  // Papers from a burst bag, blown along the lanes.
  for (let i = 0; i < (GeoBuilder.facade ? 16 : 0); i++) {
    const x = -W / 2 + 1 + h(i + 200) * (W - 2);
    const y = 5 + h(i + 220) * (D - 7);
    b.box(0.22, 0.006, 0.3, x, 0.013, -y, i % 4 ? '#d8d2c2' : '#c8c2b0', 0, h(i + 240) * 6, 0);
  }
  // Traffic cones, one knocked over and rolled.
  for (let i = 0; i < 5; i++) {
    const x = -W / 2 + 1.5 + h(i + 300) * (W - 3);
    const y = 6 + h(i + 320) * (D - 10);
    if (blocked(x, y, 0.5)) continue;
    const down = i % 3 === 1;
    b.box(0.34, 0.04, 0.34, x, 0.02, -y, '#1c1c1f', 0, h(i) * 2, 0);
    const cone = new THREE.ConeGeometry(0.15, 0.55, 10);
    if (down) {
      b.add(cone, '#e8641e', x + 0.25, 0.15, -y, 0, h(i) * 3, Math.PI / 2 - 0.1);
      b.add(new THREE.CylinderGeometry(0.075, 0.095, 0.08, 10), '#ecebe4', x + 0.25, 0.15, -y, 0, h(i) * 3, Math.PI / 2 - 0.1);
    } else {
      b.add(cone, '#e8641e', x, 0.315, -y);
      b.add(new THREE.CylinderGeometry(0.075, 0.095, 0.08, 10), '#ecebe4', x, 0.34, -y);
    }
  }
  // A scooter dropped on its side, mirror snapped off, and the rider's slipper beside it.
  for (let tries = 0; tries < 6; tries++) {
    const x = -W / 2 + 2 + h(tries + 400) * (W - 4);
    const y = 10 + h(tries + 410) * (D - 16);
    if (blocked(x, y, 1.1)) continue;
    const r = h(tries + 420) * 6;
    const c = Math.cos(r);
    const sn = Math.sin(r);
    const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * sn, -y - dx * sn + dz * c];
    b.box(0.5, 0.34, 1.1, x, 0.19, -y, '#b8282a', 0, r, Math.PI / 2 - 0.15);
    const [qx, qz] = at(0.24, -0.12);
    b.box(0.14, 0.2, 0.5, qx, 0.2, qz, '#1c1c1f', 0, r, 0);
    for (const dz of [-0.55, 0.55]) {
      const [wx, wz] = at(0, dz);
      b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 12), '#1a1a1c', wx, 0.2, wz, 0, r, 0);
    }
    const [sx2, sz2] = at(0.9, 0.4);
    b.box(0.1, 0.035, 0.26, sx2, 0.018, sz2, '#3a6aa0', 0, r + 0.8, 0);
    break;
  }
  // The police barricades that were meant to hold the jam: striped, pushed onto the shoulder.
  for (const [x, y, r] of [[-W / 2 + 1.0, 3.2, 0.25], [W / 2 - 1.2, 7.5, -0.4], [-W / 2 + 0.9, 18.5, 1.4]] as Array<[number, number, number]>) {
    if (blocked(x, y, 1)) continue;
    for (const k of [-0.7, 0.7]) b.box(0.06, 0.9, 0.06, x + k * Math.cos(r), 0.45, -y + k * Math.sin(r), '#2a2a2e', 0, r, 0);
    for (let k = 0; k < 6; k++) b.box(0.25, 0.32, 0.05, x + (k - 2.5) * 0.25 * Math.cos(r), 0.65, -y + (k - 2.5) * 0.25 * Math.sin(r), k % 2 ? '#f2c230' : '#1c1c1f', 0, -r, 0);
  }
}

/** A wire shopping trolley, a few things left in it. */
function trolley(b: GeoBuilder, i: number, x: number, z: number, r: number): void {
  const [c, s] = [Math.cos(r), Math.sin(r)];
  const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
  const bar = (dx: number, y: number, dz: number, w: number, h: number, d: number, col = '#b8bec4'): void => {
    const [px, pz] = at(dx, dz);
    b.box(w, h, d, px, y, pz, col, 0, r, 0);
  };
  // The basket: rails round the top and bottom, wires between them.
  for (const [y, w, d] of [[0.42, 0.44, 0.7], [0.86, 0.52, 0.84]] as const) {
    for (const k of [-1, 1]) {
      bar((k * w) / 2, y, 0, 0.022, 0.022, d);
      bar(0, y, (k * d) / 2, w, 0.022, 0.022);
    }
  }
  bar(0, 0.42, 0, 0.44, 0.012, 0.7, '#8f969c');
  for (let k = 0; k < 9; k++) for (const e of [-1, 1]) bar(e * 0.24, 0.64, -0.36 + k * 0.09, 0.008, 0.44, 0.008);
  for (let k = 0; k < 5; k++) for (const e of [-1, 1]) bar(-0.2 + k * 0.1, 0.64, e * 0.385, 0.008, 0.44, 0.008);
  bar(0, 1.0, 0.5, 0.54, 0.035, 0.035, '#c8281f');
  for (const e of [-1, 1]) {
    bar(e * 0.25, 0.93, 0.45, 0.02, 0.16, 0.02);
    bar(e * 0.21, 0.26, 0, 0.022, 0.022, 0.72);
    bar(e * 0.21, 0.34, 0.3, 0.02, 0.18, 0.02);
    for (const f of [-1, 1]) {
      const [px, pz] = at(e * 0.21, f * 0.32);
      b.cylinder(0.055, 0.03, px, 0.06, pz, '#1c1c1f', 10);
      b.box(0.02, 0.2, 0.02, px, 0.16, pz, '#8f969c', 0, r, 0);
    }
  }
  for (let k = 0; k < 3; k++) {
    const [px, pz] = at(-0.1 + (k % 2) * 0.2, -0.2 + k * 0.18);
    b.rbox(0.16, 0.22, 0.12, px, 0.54, pz, SHELF_GOODS[(i * 3 + k * 2) % SHELF_GOODS.length]!, 0.015, 1, 0, r + k, 0);
  }
}

/** Muted colours for luggage and bags people dropped. */
const BAG_COLOURS = ['#3a4250', '#5a3a2e', '#2f4a3a', '#6a5a48', '#44383e', '#7a2e2a'];

/** A stencilled board on a post: the government staff parking where the Colonel's SUV stands. */
function govtSign(): THREE.Group {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d');
  const grp = new THREE.Group();
  if (x) {
    x.fillStyle = '#2f3a2a';
    x.fillRect(0, 0, 256, 128);
    x.strokeStyle = '#e8e4d8';
    x.lineWidth = 6;
    x.strokeRect(6, 6, 244, 116);
    x.fillStyle = '#f2c230';
    x.font = 'bold 30px sans-serif';
    x.textAlign = 'center';
    x.fillText('GOVT. STAFF', 128, 48);
    x.fillText('PARKING', 128, 82);
    x.fillStyle = '#e8e4d8';
    x.font = 'bold 15px sans-serif';
    x.fillText('AUTHORISED VEHICLES ONLY', 128, 110);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshBasicMaterial({ map: tex, color: '#b8b4a8' }));
    board.position.set(1.5, 1.75, 3.15);
    board.rotation.x = -0.35;
    grp.add(board);
  }
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.08), new THREE.MeshLambertMaterial({ color: '#3a3c42' }));
  post.position.set(1.5, 0.75, 3.1);
  grp.add(post);
  return grp;
}

/**
 * One recognisable dropped item (a suitcase, backpack, plastic bag, water bottle, newspaper,
 * slipper pair or tiffin), so the litter on the floor reads as a city that left in a hurry.
 */
function droppedItem(b: GeoBuilder, i: number, x: number, y: number, r: number): void {
  const col = BAG_COLOURS[i % BAG_COLOURS.length]!;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, -y - dx * s + dz * c];
  switch (i % 7) {
    case 0: { // Suitcase on its side, with handle and wheels.
      b.box(0.62, 0.22, 0.42, x, 0.11, -y, col, 0, r, 0);
      b.box(0.64, 0.03, 0.44, x, 0.11, -y, '#1c1c1f', 0, r, 0);
      const [hx, hz] = at(0.33, 0);
      b.box(0.04, 0.05, 0.16, hx, 0.13, hz, '#1c1c1f', 0, r, 0);
      break;
    }
    case 1: { // Backpack lying flat with a front pocket and straps.
      b.box(0.36, 0.16, 0.46, x, 0.08, -y, col, 0, r, 0);
      const [px, pz] = at(0, 0.18);
      b.box(0.26, 0.1, 0.16, px, 0.1, pz, '#2a2a2e', 0, r, 0);
      const [sx2, sz2] = at(0, -0.3);
      b.box(0.3, 0.03, 0.14, sx2, 0.02, sz2, '#1c1c1f', 0, r, 0);
      break;
    }
    case 2: // Plastic bag, half flat.
      b.box(0.34, 0.1, 0.26, x, 0.05, -y, '#d8d4c8', 0, r, 0.2);
      b.box(0.1, 0.06, 0.04, x, 0.12, -y, '#d8d4c8', 0, r, 0);
      break;
    case 3: { // Water bottles rolled on the ground.
      for (const k of [0, 1]) {
        const [bx, bz] = at(k * 0.22 - 0.1, k * 0.08);
        b.box(0.08, 0.08, 0.26, bx, 0.04, bz, '#9cc8dc', 0, r + k * 0.6, 0);
        const [cx2, cz2] = at(k * 0.22 - 0.1, k * 0.08 + 0.15);
        b.box(0.05, 0.05, 0.04, cx2, 0.04, cz2, '#2e6fb7', 0, r + k * 0.6, 0);
      }
      break;
    }
    case 4: // Newspaper, opened and dropped.
      b.box(0.5, 0.01, 0.36, x, 0.01, -y, '#e2ddd0', 0, r, 0);
      b.box(0.2, 0.012, 0.08, x, 0.012, -y + 0.08, '#6a6a6a', 0, r, 0);
      break;
    case 5: { // A pair of rubber slippers.
      for (const k of [-1, 1]) {
        const [fx, fz] = at(k * 0.09, k * 0.04);
        b.box(0.1, 0.03, 0.26, fx, 0.015, fz, '#2e6fb7', 0, r + k * 0.3, 0);
      }
      break;
    }
    default: { // Steel tiffin box on its side.
      b.cylinder(0.11, 0.3, x, 0.11, -y, '#b8bec4', 8);
      b.box(0.24, 0.02, 0.04, x, 0.23, -y, '#8a9096', 0, r, 0);
    }
  }
}


/** Where the moon sits relative to the point it lights. */
const MOON_OFFSET = new THREE.Vector3(-8, 20, 6);
/**
 * 3D view of an on-foot section: a dark supermarket lit by flickering tubes and Raj's torch.
 * Shares the game's WebGL renderer; the level geometry is rebuilt per layout.
 */
/** Shelf kinds tall enough to block the shoulder camera (see Shelf.kind in systems/foot.ts). */
const TALL_KINDS = new Set([0, 2, 3, 7, 9, 10, 21, 23, 26, 31, 32]);

/** Ground covered in one stride at a walk and at a gallop, before speed stretches it (metres). */
const DOG_STRIDE = { walk: 0.5, run: 1.0 };

/** A lit exit sign: a small dark-green box with a white arrow pointing down through the door. */
function exitSign(b: GeoBuilder, g: GeoBuilder, x: number, y: number, z: number, face = 1): void {
  b.box(0.86, 0.3, 0.07, x, y, z, '#22262c');
  g.box(0.78, 0.22, 0.02, x, y, z + face * 0.035, '#0f6a3c');
  const f = z + face * 0.05;
  g.box(0.035, 0.12, 0.01, x + 0.24 * face, y + 0.015, f, '#dff5e6');
  for (const s of [-1, 1]) g.box(0.03, 0.08, 0.01, x + 0.24 * face + s * 0.022, y - 0.045, f, '#dff5e6', 0, 0, s * -0.75);
  // E X I T, in plain strokes.
  const w = (dx: number, dy: number, sx: number, sy: number, r = 0): void => {
    g.box(sx, sy, 0.01, x + (dx - 0.1) * face, y + dy, f, '#dff5e6', 0, 0, r * face);
  };
  w(-0.2, 0, 0.018, 0.12);
  for (const q of [-0.05, 0, 0.05]) w(-0.17, q, 0.06, 0.018);
  for (const r of [-0.55, 0.55]) w(-0.07, 0, 0.018, 0.135, r);
  w(0.02, 0, 0.018, 0.12);
  w(0.1, 0.05, 0.085, 0.018);
  w(0.1, 0, 0.018, 0.12);
}

export class Foot3D {
  private readonly scene = new THREE.Scene();
  /** The ceiling indoors and its light fittings: drawn only when the camera is down in the room. */
  private ceiling: THREE.Mesh | null = null;
  private ceilGlow: THREE.Mesh | null = null;
  /** Dusty light shafts under the fittings and through the windows, indoors. */
  private shafts: LightShafts | null = null;
  /** Off on Low graphics (set by main). */
  shaftsOn = true;
  /** Ceiling fans in the flat and the apartment lobby: their blades turn slowly (the power flickers). */
  private readonly fans: THREE.Object3D[] = [];
  /** Contact patches under the zombies, one draw for them all (the living have their own). */
  private readonly zBlobs = new BlobLayer(48);
  /** Compile every shader of a freshly built level before its first frame. */
  private warmNext = true;
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.3, 200);
  private readonly moonAim = new THREE.Vector3();
  private readonly mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private readonly glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  /** Weapons: smooth shaded, bare steel reflecting the room and flashing as it turns. */
  private readonly weaponMat = (() => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    addSteelGlint(m);
    dressWeapons(m);
    return m;
  })();
  /** The level's floors, walls and props: the same look plus procedural grime (characters stay clean). */
  private readonly levelMat = (() => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    addGrime(m, 0.85);
    addSurfaces(m);
    addHeroWindow(m);
    return m;
  })();
  private level: THREE.Mesh | null = null;
  /** The painted boards of the level, in one mesh. */
  private readonly signs: SignReq[] = [];
  private signMesh: THREE.Mesh | null = null;
  /** The place beyond the way out, and how deep the bay is where the family came in (both indoors only). */
  private annex: Annex | null = null;
  private entry = 0;
  private glow: THREE.Mesh | null = null;
  private readonly raj = new THREE.Group();
  private rajFig: Figure;
  /** How worn the family's clothes are (by chapter). */
  private wear = 0;
  /** Where the swing points Raj's right arm (an unparented helper: only its rotation is used). */
  private readonly arm = new THREE.Group();
  /** The weapon in Raj's right hand: a child of his forearm, at the palm. */
  private readonly grip = new THREE.Group();
  private readonly armFrom: THREE.Quaternion[] = [];
  private wasAiming = false;
  private readonly swingQ = new THREE.Quaternion();
  /** Turns the helper's +z (where the weapon points) onto the arm's hanging -y. */
  private static readonly ARM_DOWN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private readonly sheru: Dog;
  /** Tanvi and Lara, following Raj down through the building. */
  private readonly followers: Follower[] = [];
  /** Tanvi and Lara's minds (systems/family.ts), and the level they were last set up for. */
  private readonly family = new Family();
  private familyFor: FootLevel | null = null;
  /** Sheru's mind (systems/sheru.ts) and the legs that carry it. */
  private readonly mind = new Sheru();
  private readonly dog = this.mind.legs;
  private smells: Smell[] = [];
  /** Top view (the classic) or over Raj's shoulder (see views.ts). */
  footView: FootView = 'top';
  private readonly shoulder = new ShoulderCam();
  /** Seconds since the player last turned the third-person camera by hand. */
  private camHeld = 9;
  private readonly dogWorld = { blocked: (x: number, y: number, r: number) => this.world.blocked(x, y, r), width: 1, depth: 1 };
  private readonly dogNear: SheruZombie[] = [];
  private readonly dogLast = { x: 0, y: 0 };
  private readonly ndc = new THREE.Vector3();
  private readonly dogSeen = (x: number, y: number): boolean => this.onScreen(x - this.world.level.width / 2, -y);
  private dogFace = 0;
  private dogPhase = 0;
  private dogStride = 0;
  /** Seconds until Sheru can grab another zombie's leg. */
  private biteCd = 6;
  /** Seconds left of a bite hold (he stands his ground, tugging). */
  private biting = 0;
  /** How far into each posture he is, eased so nothing snaps. */
  private readonly mood = { run: 0, sit: 0, lie: 0, sniff: 0, alert: 0, growl: 0, mark: 0, wag: 0.6, look: 0 };
  private walkPhase = 0;
  private stride = 0;
  /** Raj's shown heading: it turns toward his facing instead of snapping, and he banks into turns. */
  private rajYaw = Number.NaN;
  private rajTurn = 0;
  /** 0..1: weapon up and knees bent, with a zombie close. */
  private readyK = 0;
  /** Called when Sheru barks or growls, for the sound. */
  onBark: ((kind: 'bark' | 'growl') => void) | null = null;
  /** Tanvi or Lara said or did something (a warning, a find, a shove), for a sound. */
  onFamilyCall: ((who: 'tanvi' | 'lara', kind: FamilyCall['kind']) => void) | null = null;
  private readonly armMeshes: Record<'bat' | 'machete' | 'axe', THREE.Mesh>;
  /** The pistol in Raj's hand while he aims, a muzzle flash and a tracer for each shot. */
  private readonly pistol: THREE.Mesh;
  private readonly flash: THREE.Mesh;
  private readonly tracer: THREE.Mesh;
  private flashT = 0;
  /** The sea, river or pool on the open-air levels: the moving water shader the drives use. */
  private readonly waterMat = new WaterMaterial();
  private falls: Falls | null = null;
  private butterflies: Butterflies | null = null;
  private water: THREE.Mesh | null = null;
  /** The camp's survivors going about their day: one animated crowd mesh (idle, shifting, looking about). */
  private people: THREE.Mesh | null = null;
  private peopleB: CrowdBuilder | null = null;
  /** The lighthouse's two beams, turning over the sea (only on the headland). */
  private readonly beam: THREE.Group;
  private lampAt: [number, number, number] | null = null;
  private waterGeo: THREE.BufferGeometry | null = null;
  private readonly zombieMeshes: Array<ZombieSlot> = [];
  /** At most 6 bodies simulate at once; older ones freeze where they lie. */
  private readonly ragdolls = new RagdollPool(6);
  /** Little cubes for dust (always) and blood (only when the setting is on). */
  private readonly bits: Array<{ m: THREE.Mesh; v: THREE.Vector3; life: number }> = [];
  private bitNext = 0;
  private readonly pools: Array<{ m: THREE.Mesh; life: number }> = [];
  private poolNext = 0;
  /** Blood setting: off shows dust only. */
  blood = false;
  private readonly crateMeshes: Array<{ g: THREE.Group; bar: THREE.Mesh; lid: THREE.Mesh }> = [];
  private readonly exit: THREE.Mesh;
  private readonly hazards: THREE.Group;
  private readonly hazardMat: THREE.MeshBasicMaterial;
  private readonly headlights: THREE.Group;
  private readonly headMat: THREE.MeshBasicMaterial;
  /** The SUV of this level, when the family leaves in it. */
  private ride: ParkedCar | null = null;
  private rideSeats: THREE.Group[] = [];
  private rideHome = false;
  /** The others' own way out, once Raj has left: Tanvi, Lara, Sheru. */
  private readonly leaving = new Map<'tanvi' | 'lara' | 'sheru', LeaveWalk>();
  private leftAt: { x: number; y: number; alive: boolean } | null = null;
  /** 0..1: how far the top view has come down for the way out. */
  private leaveK = 0;
  private lastT = -1;
  private lastPx = Number.NaN;
  private lastPz = 0;
  /** Raj's speed over the ground as drawn (m/s): his legs keep to it. */
  private rajSpeed = 0;
  private readonly torch: THREE.SpotLight;
  private readonly tubes: THREE.PointLight[] = [];
  /** Soft glows round the outdoor lamps and fires. */
  private readonly halos = new HaloLayer();
  /** The flames themselves: drums, tyres, the cooking fire. */
  private readonly fires = new FireLayer();
  /** Outdoors: the sky, and the hills and towns beyond the fog. */
  private sky: SkyDome | null = null;
  private far: THREE.Mesh | null = null;
  /** The air's colour for this level: the fog, the horizon and the background. */
  private readonly air = new THREE.Color('#0f1116');
  private readonly popEls: HTMLDivElement[] = [];
  private readonly popLife = new Float32Array(POPUPS);
  private readonly popPos: THREE.Vector3[] = [];
  private popNext = 0;
  private readonly tmp = new THREE.Vector3();
  private w = 1;
  private h = 1;
  private time = 0;
  private shake = 0;
  /** 1 normal; lower with the Less camera shake setting. */
  shakeScale = 1;
  private hurtFlash = 0;
  private builtFor: FootWorld | null = null;
  private layoutKey = '';

  constructor(private readonly gl: THREE.WebGLRenderer, private readonly world: FootWorld, host: HTMLElement) {
    this.scene.background = new THREE.Color('#0f1116');
    this.scene.fog = new THREE.Fog('#0f1116', 22, 48);
    this.hemi = new THREE.HemisphereLight('#8fa0c8', '#2a2622', 0.9);
    this.scene.add(this.hemi);
    const moon = new THREE.DirectionalLight('#a9bcff', 0.9);
    moon.position.set(-8, 20, 6);
    moon.castShadow = true;
    seeStandIns(moon);
    moon.shadow.camera.left = -20;
    moon.shadow.camera.right = 20;
    moon.shadow.camera.top = 24;
    moon.shadow.camera.bottom = -24;
    // Finer, soft-edged shadows on desktops (the box is 40 x 48 m: 1024 texels left them blocky);
    // phones keep the lighter map.
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    moon.shadow.mapSize.setScalar(shadowRes(coarse));
    moon.shadow.radius = shadowSoft(2.5);
    // A tight near/far range keeps the shadow depth precise (the default reaches 500 m).
    moon.shadow.camera.near = 1;
    moon.shadow.camera.far = 60;
    // Without a bias, flat floors and shelves shadow themselves in speckled stripes (shadow acne)
    // that swim as the camera moves: the flicker seen in shops and the mall.
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.03;
    this.scene.add(moon, moon.target);
    this.moon = moon;

    // Raj with his torch.
    this.rajFig = new Figure(armed(LOOKS.raj), this.mat, this.glowMat);
    this.raj.add(this.rajFig.root);
    this.armMeshes = {
      bat: new THREE.Mesh(weaponModel('bat'), this.weaponMat),
      machete: new THREE.Mesh(weaponModel('machete'), this.weaponMat),
      axe: new THREE.Mesh(weaponModel('axe'), this.weaponMat),
    };
    this.pistol = new THREE.Mesh(weaponModel('pistol'), this.weaponMat);
    this.pistol.visible = false;
    // Up and back in the fist, so the palm fills the grip and the first finger meets the trigger.
    this.pistol.position.set(0, 0.045, -0.03);
    for (const m of [...Object.values(this.armMeshes), this.pistol]) {
      m.castShadow = true;
      this.grip.add(m);
    }
    {
      // A star of crossed petals for the flash, and a thin streak for the tracer; both unlit.
      const g = new GeoBuilder();
      for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) g.ellipsoid(0.05, 0.05, 0.2, 0, 0, 0.12, '#ffe7a0', 6, 0, 0, a);
      g.ellipsoid(0.09, 0.09, 0.09, 0, 0, 0.02, '#fff6d8', 8);
      this.flash = new THREE.Mesh(g.build(), this.glowMat);
      const t = new GeoBuilder();
      t.box(0.014, 0.014, 1, 0, 0, 0.5, '#fff0c8');
      this.tracer = new THREE.Mesh(t.build(), this.glowMat);
      this.flash.visible = this.tracer.visible = false;
      this.scene.add(this.flash, this.tracer);
    }
    {
      // Two long, faint cones of light back to back, added on top of the scene.
      const mat = new THREE.MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      this.beam = new THREE.Group();
      for (const s of [-1, 1]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 34, 16, 1, true), mat);
        cone.rotation.z = (s * Math.PI) / 2;
        cone.position.x = s * 17;
        this.beam.add(cone);
      }
      this.beam.visible = false;
      this.scene.add(this.beam);
    }
    this.rajFig.handR.add(this.grip);
    this.grip.position.copy(this.rajFig.holdR);
    this.rajFig.setGrip('R', 1);
    this.scene.add(this.raj);
    this.sheru = new Dog(this.mat);
    this.scene.add(this.sheru.root);
    for (const [look, gap] of [[LOOKS.tanvi, 1.5], [LOOKS.lara, 2.7]] as Array<[Look, number]>) {
      const fig = new Figure(look, this.mat, this.glowMat);
      fig.root.visible = false;
      this.scene.add(fig.root);
      this.followers.push({ fig, x: 0, y: 0, face: 0, phase: 0, stride: 0, gap, turn: 0, run: 0, arms: { hold: 0, clasp: 0, hide: 0, guard: 0, point: 0, pointA: 0, shove: 0 } });
    }
    this.torch = new THREE.SpotLight('#fff1c8', 60, 16, 0.6, 0.55, 1.3);
    // On High the torch casts shadows: zombies throw long shapes away from its beam. Bodies cast
    // with their cheap stand-ins, as for the moon.
    seeStandIns(this.torch);
    this.torch.shadow.mapSize.setScalar(1024);
    this.torch.shadow.camera.near = 0.3;
    this.torch.shadow.camera.far = 16;
    this.torch.shadow.bias = -0.0006;
    this.torch.shadow.normalBias = 0.02;
    this.torch.shadow.radius = 3;
    this.scene.add(this.torch, this.torch.target);

    const bitGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(bitGeo, new THREE.MeshLambertMaterial({ color: '#8a8070', transparent: true }));
      m.visible = false;
      this.scene.add(m);
      this.bits.push({ m, v: new THREE.Vector3(), life: 0 });
    }
    const poolGeo = new THREE.CircleGeometry(0.55, 12);
    poolGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(poolGeo, new THREE.MeshLambertMaterial({ color: '#3a0607', transparent: true, depthWrite: false }));
      m.visible = false;
      m.renderOrder = 1;
      this.scene.add(m);
      this.pools.push({ m, life: 0 });
    }

    // The way out: a soft pool of warm light on the ground, only once it is open.
    const glow = glowTexture();
    const exitGeo = new THREE.PlaneGeometry(4.6, 3.4);
    exitGeo.rotateX(-Math.PI / 2);
    this.exit = new THREE.Mesh(exitGeo, new THREE.MeshBasicMaterial({ color: '#ffd9a0', map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.exit.visible = false;
    this.scene.add(this.exit);
    // The SUV's hazard lights, blinking to call him over, and its headlights once he is in.
    const lampGeo = new THREE.PlaneGeometry(0.7, 0.7);
    this.hazards = new THREE.Group();
    this.hazardMat = new THREE.MeshBasicMaterial({ color: '#ffa030', map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const m = new THREE.Mesh(lampGeo, this.hazardMat);
      m.position.set(sx * 0.8, 0.86, sz * 2.42);
      m.rotation.y = sx * sz * 0.78;
      this.hazards.add(m);
    }
    this.headlights = new THREE.Group();
    this.headMat = new THREE.MeshBasicMaterial({ color: '#fff0cc', map: glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const poolGeo2 = new THREE.PlaneGeometry(3.6, 9).rotateX(-Math.PI / 2);
    const poolM = new THREE.Mesh(poolGeo2, this.headMat);
    poolM.position.set(0, 0.05, -6.2);
    this.headlights.add(poolM);
    this.genLamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff3a2a' }));
    this.flood = new THREE.SpotLight('#f4f8ff', 160, 40, 0.9, 0.5, 1.2);
    this.scene.add(this.genLamp, this.flood, this.flood.target);

    const layer = document.createElement('div');
    layer.className = 'popups';
    host.appendChild(layer);
    for (let i = 0; i < POPUPS; i++) {
      const el = document.createElement('div');
      el.className = 'popup';
      el.hidden = true;
      layer.appendChild(el);
      this.popEls.push(el);
      this.popPos.push(new THREE.Vector3());
    }
  }

  private readonly moon: THREE.DirectionalLight;
  private readonly genLamp: THREE.Mesh;
  private readonly flood: THREE.SpotLight;
  private readonly hemi: THREE.HemisphereLight;

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Rebuilds the floor, shelves and pools of meshes for the current layout. */
  private build(): void {
    const fw = this.world;
    this.builtFor = fw;
    const { width: W, depth: D } = fw.level;
    const ox = -W / 2;
    const b = new GeoBuilder();
    const g = new GeoBuilder();
    this.peopleB = new CrowdBuilder();
    this.genAt = null;
    this.familyFor = null;
    if (this.rig) this.rig.visible = false;
    this.ride = null;
    fw.way = null;
    this.dogWorld.width = fw.level.width;
    this.dogWorld.depth = fw.level.depth;
    this.resetSheru();
    this.biting = 0;
    this.biteCd = 6;
    this.rajYaw = Number.NaN;
    this.rajTurn = 0;
    this.readyK = 0;
    const layout = fw.level.layout;
    const indoor = layout === 'mall' || layout === 'apartment' || layout === 'flat' || layout === 'stairwell';
    // Daylight for the places to explore; the night levels keep the moon and Raj's torch.
    const day = fw.level.time ? DAY_LIGHT[fw.level.time] : null;
    this.hemi.color.set(day ? day.hemi : '#8fa0c8');
    this.hemi.groundColor.set(day ? day.ground : '#2a2622');
    this.hemi.intensity = day ? day.hemiI : 0.9;
    this.moon.color.set(day ? day.sun : '#a9bcff');
    this.moon.intensity = day ? day.sunI : 0.9;
    // What steel on the weapons reflects: the lit ceiling indoors, the sky outside, and the key light.
    glintUniforms.uGlintTop.value.set(day ? day.hemi : '#8fa0c8').lerp(new THREE.Color(indoor ? '#e8e4dc' : '#ffffff'), indoor ? 0.55 : day ? 0.3 : 0.1);
    glintUniforms.uGlintLow.value.set(day ? day.ground : '#2a2622').multiplyScalar(0.5);
    glintUniforms.uGlintCol.value.set(indoor ? '#fff2dc' : day ? day.sun : '#c8d4ff');
    const fog = this.scene.fog as THREE.Fog;
    fog.near = day ? day.fogNear : 22;
    fog.far = day ? 70 : 48;
    this.waterGeo = null;
    this.falls?.dispose();
    this.falls = null;
    this.butterflies?.dispose();
    this.butterflies = null;
    this.lampAt = null;
    this.signs.length = 0;
    if (this.fires.mesh) this.scene.remove(this.fires.mesh);
    this.fires.dispose();
    this.air.set(day ? day.sky : indoor ? '#0f1116' : layout === 'roadblock' ? '#131722' : '#151b29');
    this.buildAround(indoor);
    this.buildFloor(b, g, W, D);
    if (!indoor) edgeGreen(b, fw.level, W * 3 + D);
    // (buildFloor sets lampAt when the level has a lighthouse.)
    const lamp = this.lampAt as [number, number, number] | null;
    this.beam.visible = !!lamp;
    if (lamp) this.beam.position.set(lamp[0], lamp[1], lamp[2]);
    for (const sh of [...fw.shelves, ...fw.decor]) this.buildShelf(b, g, ox + sh.x, -sh.y, sh.hw, sh.hh, sh.kind, sh.x, sh.y);
    // Things people dropped as they ran: bags, cases, bottles and papers, not loose coloured blocks.
    for (let i = 0; i < (layout === 'flat' ? 0 : 12); i++) {
      const x = ox + ((i * 7.3) % (W - 2)) + 1;
      const y = 8 + ((i * 11.7) % (D - 10));
      if (fw.blocked(x - ox, y, 0.4)) continue;
      droppedItem(b, i, x, y, i * 0.7);
    }
    // Shopping trolleys left mid-aisle, goods knocked off the shelves, a red emergency strip.
    if (layout === 'mall') {
      fw.things.forEach((t, i) => t.kind === 'trolley' && trolley(b, i, ox + t.x, -t.y, t.turn));
      for (let i = 0; i < 18; i++) {
        const x = ox + ((i * 5.3) % (W - 2)) + 1;
        const y = 5 + ((i * 7.9) % (D - 8));
        if (fw.blocked(x - ox, y, 0.25)) continue;
        b.box(0.18, 0.3, 0.24, x, 0.09, -y, SHELF_GOODS[(i * 5) % SHELF_GOODS.length]!, Math.PI / 2, i, 0);
      }
      for (const sx of [-1, 1]) g.box(0.05, 0.08, D * 0.8, sx * (W / 2 - 0.02), 3.4, -D / 2, '#ff3a2a');
    } else if (!indoor) {
      // Things people dropped as they ran.
      for (let i = 0; i < 10; i++) {
        const x = ox + ((i * 6.7) % (W - 2)) + 1;
        const y = 4 + ((i * 9.3) % (D - 6));
        if (fw.blocked(x - ox, y, 0.4)) continue;
        droppedItem(b, i + 5, x, y, i);
      }
    }
    this.level?.geometry.dispose();
    this.glow?.geometry.dispose();
    if (!this.level) {
      this.level = setMesh(b, this.levelMat);
      this.level.receiveShadow = true;
      this.level.castShadow = true;
      this.glow = new THREE.Mesh(g.build(), this.glowMat);
      this.scene.add(this.level, this.glow);
    } else {
      this.level.geometry = b.build(true);
      this.glow!.geometry = g.build();
    }
    if (this.people) {
      this.scene.remove(this.people);
      this.people.geometry.dispose();
      this.people = null;
    }
    if (this.peopleB && !this.peopleB.empty) {
      this.people = crowdMesh(this.peopleB.build());
      this.scene.add(this.people);
    }
    this.peopleB = null;
    if (this.water) {
      this.scene.remove(this.water);
      this.water.geometry.dispose();
      this.water = null;
    }
    if (this.waterGeo) {
      this.water = new THREE.Mesh(this.waterGeo, this.waterMat);
      this.water.receiveShadow = false;
      this.scene.add(this.water);
    }
    // Point lights: tube lights indoors, canopy lamps at the pump, burning barrels at the gates.
    for (const l of this.tubes) this.scene.remove(l);
    this.tubes.length = 0;
    const lights: Array<[number, number, string, number]> =
      layout === 'mall' ? [[-W / 4, 8, '#dfe6ff', 14], [W / 4, 15, '#dfe6ff', 14], [-W / 4, 22, '#dfe6ff', 14], [W / 4, 29, '#dfe6ff', 14], [1.6, -2.4, '#ffd9a0', 36]]
      : layout === 'apartment' ? [[0, 3, '#ffe2b0', 10], [-W / 2 + 3.5, 7.5, '#ffcf8a', 7], [-5, 20, '#dfe6ff', 10], [5, 26, '#dfe6ff', 9], [0, D + 3, '#ffe2b0', 12]]
      // The flat: the bedside lamp, the TV's cold glow, the kitchen tube, and the hall bulb by the door.
      : layout === 'flat' ? [[0, 2, '#ffcf8a', 7], [-W / 2 + 1.2, 9.5, '#8fb4ff', 9], [W / 2 - 1.5, 9, '#e8f0ff', 6], [0, D - 1.5, '#ffe2b0', 6]]
      // The stairwell: one dim tube per landing, the middle one dying.
      : layout === 'stairwell' ? [[0, 4, '#dfe6ff', 6], [0, 15, '#dfe6ff', 6], [0, 26, '#dfe6ff', 5], [0, D - 0.5, '#ffe2b0', 8]]
      // Street lamps on the shoulders (the second one dying), and the burning tyres far ahead.
      : layout === 'roadblock' ? [...ROADBLOCK_LAMPS(W), [4, D - 3, '#ff9a40', 14]]
      : layout === 'pump' ? [[-6, 11, '#f4f8ff', 20], [6, 11, '#f4f8ff', 20], [-5, 21, '#ffd9a0', 10], [6, 25, '#ffd9a0', 6]]
      // The camp: a light over each drum fire, and the string bulbs over the mess.
      : layout === 'camp' ? [...CAMP_FIRES(W, D).map(([x, y]) => [x - W / 2, y, '#ff9a40', 18] as [number, number, string, number]), [0, 4, '#ffd9a0', 14], [0, CAMP_BACK_TENT_Y(D) - 3, '#ffcf8a', 14]]
      // The temple's lamp before the shrine; daylight does the rest out there.
      : layout === 'temple' ? [[0, D - 9.5, '#ffb050', 8]]
      : layout === 'falls' || layout === 'shore' ? []
      : [[-W / 2 + 4, 14, '#ff9a40', 22], [W / 2 - 5, 24, '#ff9a40', 22], [0, 4, '#ffd9a0', 16], [-3, 28, '#ff9a40', 18]];
    // Red and blue from the police cars below, through the flat's windows.
    if (layout === 'flat') lights.push([W / 2 + 0.3, 4, '#ff3a2a', 0], [W / 2 + 0.3, 11, '#3a6aff', 0]);
    for (const [x, y, col, i] of lights) {
      const l = new THREE.PointLight(col, i, indoor ? 11 : 13, 1.4);
      l.position.set(x, indoor ? 3.6 : 3.2, -y);
      l.userData.base = i;
      this.scene.add(l);
      this.tubes.push(l);
    }
    this.buildCeiling(indoor ? layout : null, W, D, lights);
    if (this.signMesh) {
      this.scene.remove(this.signMesh);
      this.signMesh.geometry.dispose();
      const m = this.signMesh.material as THREE.MeshLambertMaterial;
      m.map?.dispose();
      m.dispose();
    }
    this.signMesh = signMesh(this.signs);
    if (this.signMesh) this.scene.add(this.signMesh);
    this.buildShafts(indoor ? layout : null, W, lights);
    // Outdoors, a soft glow round each lamp and fire so they read from across the yard.
    if (this.halos.mesh) this.scene.remove(this.halos.mesh);
    this.halos.dispose();
    if (!indoor) {
      for (const [x, y, col, i] of lights) {
        if (i <= 0) continue;
        const fire = col === '#ff9a40';
        this.halos.add(x, fire ? 1.2 : 3.2, -y, fire ? 1.6 : 1.1 + Math.min(1, i / 20) * 0.8, col, fire ? 1 : 0);
      }
      const m = this.halos.build(0.8);
      if (m) this.scene.add(m);
      const flames = this.fires.build();
      if (flames) this.scene.add(flames);
    }

    // Zombie figures, one per zombie slot.
    for (const z of this.zombieMeshes) {
      this.scene.remove(z.fig.root);
      z.fig.dispose();
    }
    this.zombieMeshes.length = 0;
    for (const z of fw.zombies) this.zombieMeshes.push(this.makeZombie(z.type, z.variant));
    for (const b2 of this.bits) b2.m.visible = false;
    for (const p2 of this.pools) p2.m.visible = false;
    // Crates.
    // Each crate owns its meshes' geometry and its lid, bar and marker materials: free them with it.
    for (const c of this.crateMeshes) {
      this.scene.remove(c.g);
      c.g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        if (m.material !== this.mat) (m.material as THREE.Material).dispose();
      });
    }
    this.crateMeshes.length = 0;
    for (const c of fw.crates) {
      const grp = new THREE.Group();
      const cb = new GeoBuilder();
      cb.surface = Surf.Wood;
      cb.box(0.8, 0.55, 0.6, 0, 0.275, 0, '#b08a5a');
      cb.box(0.82, 0.06, 0.1, 0, 0.45, 0, '#8a6a42');
      cb.surface = Surf.Generic;
      cb.box(0.3, 0.3, 0.02, 0, 0.3, 0.31, LOOT_COLOUR[c.kind]);
      if (c.kind === 'med') {
        cb.box(0.18, 0.05, 0.03, 0, 0.3, 0.32, '#c8281f');
        cb.box(0.05, 0.18, 0.03, 0, 0.3, 0.32, '#c8281f');
      }
      const crate = new THREE.Mesh(cb.build(), this.mat);
      crate.castShadow = true;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.64), new THREE.MeshLambertMaterial({ color: '#9a7648' }));
      lid.position.y = 0.58;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.1), new THREE.MeshBasicMaterial({ color: '#ffc21a', depthTest: false, transparent: true }));
      bar.position.y = 1.2;
      bar.renderOrder = 5;
      // Glowing marker so supplies stand out in the dark.
      const mark = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 20), new THREE.MeshBasicMaterial({ color: LOOT_COLOUR[c.kind], transparent: true, opacity: 0.55, depthWrite: false }));
      mark.rotation.x = -Math.PI / 2;
      mark.position.y = 0.02;
      grp.add(crate, lid, bar, mark);
      this.scene.add(grp);
      this.crateMeshes.push({ g: grp, bar, lid });
    }
  }

  /** The sky and the far distance round a level in the open. */
  private buildAround(indoor: boolean): void {
    if (this.far) {
      this.scene.remove(this.far);
      this.far.geometry.dispose();
      (this.far.material as THREE.Material).dispose();
      this.far = null;
    }
    if (this.sky) this.sky.mesh.visible = !indoor;
    if (indoor) return;
    const look = skyFor(this.world.level.time ?? 'night', this.air);
    if (this.sky) this.sky.set(look);
    else {
      this.sky = new SkyDome(look);
      this.scene.add(this.sky.mesh);
    }
    this.far = farRound(this.world.level, this.air);
    this.scene.add(this.far);
  }

  private makeZombie(type: ZombieKind, variant: number): ZombieSlot {
    const fig = new Figure(zombieLook(type, variant), this.mat, this.glowMat);
    this.scene.add(fig.root);
    return { fig, type, variant, puffed: false, rag: null, phase: variant * 1.7, move: 0, lx: NaN, ly: 0, face: NaN, alert: 0, turn: 0 };
  }

  /**
   * A shot: the flash at the muzzle, a streak to where the round went, and a puff where it hit a
   * wall (a hit on a zombie gets the usual hit flecks).
   */
  muzzle(x: number, y: number, hitZombie: boolean): void {
    const fw = this.world;
    const ox = -fw.level.width / 2;
    const f = fw.facing;
    const mx = ox + fw.x + Math.cos(f) * 0.72;
    const mz = -(fw.y + Math.sin(f) * 0.72);
    const my = 1.28;
    this.flash.position.set(mx, my, mz);
    this.flash.lookAt(ox + x, my, -y);
    this.flash.rotation.z = Math.random() * Math.PI;
    const tx = ox + x;
    const tz = -y;
    const len = Math.hypot(tx - mx, tz - mz);
    this.tracer.position.set(mx, my, mz);
    this.tracer.lookAt(tx, hitZombie ? 1.1 : my, tz);
    this.tracer.scale.set(1, 1, Math.max(0.1, len));
    this.flashT = 0.07;
    this.flash.visible = this.tracer.visible = true;
    if (!hitZombie) for (let i = 0; i < 4; i++) this.spawnBit(tx, 1.1, tz, '#b8b0a0', 0.5);
  }

  /** A hit lands: a few flecks fly (dust, or blood with the setting on). */
  hitFx(x: number, y: number, kill: boolean): void {
    const wx = x - this.world.level.width / 2;
    const n = kill ? 10 : 5;
    for (let i = 0; i < n; i++) this.spawnBit(wx, 1.2, -y, this.blood ? (i % 3 ? '#8a0f12' : '#b0181a') : '#9a9080', 1);
    if (kill && this.blood) {
      const p = this.pools[this.poolNext]!;
      this.poolNext = (this.poolNext + 1) % this.pools.length;
      p.life = 1;
      p.m.position.set(wx + (Math.random() - 0.5) * 0.4, 0.012, -y - 0.3);
      p.m.scale.setScalar(0.2);
      p.m.visible = true;
    }
  }

  private spawnBit(x: number, yy: number, z: number, colour: string, power: number): void {
    const b = this.bits[this.bitNext]!;
    this.bitNext = (this.bitNext + 1) % this.bits.length;
    b.m.position.set(x + (Math.random() - 0.5) * 0.3, yy, z + (Math.random() - 0.5) * 0.3);
    b.v.set((Math.random() - 0.5) * 3 * power, (1 + Math.random() * 2.5) * power, (Math.random() - 0.5) * 3 * power);
    (b.m.material as THREE.MeshLambertMaterial).color.set(colour);
    b.life = 0.6 + Math.random() * 0.4;
    b.m.visible = true;
  }

  private updateBits(dt: number): void {
    for (const b of this.bits) {
      if (b.life <= 0) continue;
      b.life -= dt;
      b.v.y -= 12 * dt;
      b.m.position.addScaledVector(b.v, dt);
      if (b.m.position.y < 0.05) {
        b.m.position.y = 0.05;
        b.v.set(0, 0, 0);
      }
      (b.m.material as THREE.MeshLambertMaterial).opacity = Math.min(1, b.life * 2);
      b.m.rotation.x += dt * 8;
      if (b.life <= 0) b.m.visible = false;
    }
    for (const p of this.pools) {
      if (p.life <= 0) continue;
      p.life -= dt / 9;
      p.m.scale.setScalar(Math.min(0.9, p.m.scale.x + dt * 1.2));
      (p.m.material as THREE.MeshLambertMaterial).opacity = Math.min(0.85, p.life * 2);
      if (p.life <= 0 || !this.blood) p.m.visible = false;
    }
  }

  /** Floor, outer walls and the way out, for each kind of place. */
  private buildFloor(b: GeoBuilder, g: GeoBuilder, W: number, D: number): void {
    const layout = this.world.level.layout;
    const sign = (q: SignReq): void => void this.signs.push(q);
    this.annex = buildExit(layout, { b, glow: g, sign }, W, D);
    this.entry = buildEntry(layout, { b, glow: g, sign }, W);
    if (layout === 'temple' || layout === 'falls' || layout === 'shore') {
      this.buildOpenGround(b, g, W, D);
      return;
    }
    if (layout === 'mall') {
      // Polished tiles that catch the few lamps still working; painted plaster walls.
      b.surface = Surf.Tile;
      for (let x = 0; x < W; x += 2) for (let y = 0; y < D; y += 2) {
        b.box(2, 0.05, 2, -W / 2 + x + 1, -0.025, -(y + 1), (x + y) % 4 === 0 ? '#8f897c' : '#7f796d');
      }
      b.surface = Surf.Plaster;
      b.box(W + 1, 4.02, 0.4, 0, 2.01, -D - 0.2, '#6a6e78'); // 2 cm taller than the side walls, so their tops don't meet flush at the corners
      for (const s of [-1, 1]) b.box(0.4, 4, D + 1, s * (W / 2 + 0.2), 2, -D / 2, '#5e626c');
      b.surface = Surf.Generic;
      for (const s of [-1, 1]) {
        b.box(W / 2 - 2, 1.0, 0.3, s * (W / 4 + 1), 0.5, 0.15, '#4a4e58');
        b.box(W / 2 - 2, 0.04, 0.32, s * (W / 4 + 1), 1.0, 0.15, '#2a2e38');
      }
      for (let x = -W / 2 + 4; x < W / 2 - 2; x += 7) b.box(3, 0.7, 0.06, x, 3.2, -D + 0.03, SHELF_GOODS[Math.abs(Math.round(x)) % SHELF_GOODS.length]!);
      g.box(2.4, 0.3, 0.05, 0, 3.8, -D + 0.05, '#ff5a4a');
      // The SUV waits outside, by the doors.
      this.parkedRig(b, -5.2, 3.7);
      return;
    }
    if (layout === 'apartment') {
      // Lobby in polished stone, the office in wood, then the parking's bare concrete with painted bays.
      for (let x = 0; x < W; x += 1) for (let y = 0; y < D; y += 1) {
        const office = x < 7 && y >= 5.5 && y < 10;
        const park = y >= 11;
        const col = park ? ((x * 3 + y * 5) % 7 < 3 ? '#6c6a66' : '#66645f')
          : office ? (y % 2 ? '#8a6a4a' : '#7f6243')
          : (x + y) % 2 ? '#d2ccbf' : '#c6bfb0';
        b.surface = park ? Surf.Concrete : office ? Surf.Wood : Surf.Tile;
        b.box(1, 0.05, 1, -W / 2 + x + 0.5, -0.025, -(y + 0.5), col);
      }
      b.surface = Surf.Generic;
      // Bay lines, bay numbers (painted blocks), oil stains, a yellow walkway down the middle.
      for (const sx of [-1, 1]) for (let y = 12; y < D - 4; y += 4.8) {
        b.box(4.2, 0.01, 0.1, sx * (W / 2 - 2.2), 0.006, -y, '#e8e4d8');
        b.box(0.5, 0.01, 0.3, sx * (W / 2 - 3.8), 0.007, -y - 0.6, '#f2c230');
      }
      for (let i = 0; i < 10; i++) b.box(0.9, 0.01, 0.6, -W / 2 + 2.2 + (i % 2) * (W - 4.4), 0.008, -13 - i * 2.1, '#3a3836', 0, i, 0);
      for (const sx of [-1, 1]) b.box(0.12, 0.01, D - 13, sx * 2.6, 0.007, -(11 + (D - 13) / 2), '#d8b02a');
      // Walls round the lobby and the parking, the stairs at the front, the gate at the back.
      const paint = PAINTS.apartment!;
      for (const sx of [-1, 1]) {
        paintedWall(b, paint, 0.4, 3.4, D + 0.3, sx * (W / 2 + 0.2), -D / 2 - 0.15);
        paintedWall(b, paint, W / 2 - 1.2, 1, 0.3, sx * (W / 4 + 0.6), 0.15);
      }
      for (const sx of [-1, 1]) paintedWall(b, paint, W / 2 - 2, 2.2, 0.3, sx * (W / 4 + 1), -D - 0.15);
      b.surface = Surf.Generic;
      // Shutter half up between the lobby and the parking.
      b.box(6, 0.9, 0.12, 0, 2.95, -11, '#8a8e96');
      for (let i = 0; i < 4; i++) b.box(6, 0.04, 0.14, 0, 2.55 + i * 0.22, -11, '#6a6e76');
      // Lobby: letter boxes, the society notice board, a potted palm, the office's sign.
      for (let i = 0; i < 6; i++) {
        b.rbox(0.14, 0.32, 0.36, W / 2 - 0.07, 1.6 - (i % 2) * 0.34, -4.6 - Math.floor(i / 2) * 0.38, i % 5 === 3 ? '#7a3428' : '#3f6aa8', 0.012, 1);
        b.box(0.01, 0.022, 0.22, W / 2 - 0.145, 1.67 - (i % 2) * 0.34, -4.6 - Math.floor(i / 2) * 0.38, '#1c1f24');
      }
      noticeBoard(b, new Rng(23), 5.4, -10.72, 0);
      pot(b, new Rng(8), W / 2 - 1, 0, -8, true);
      // The dead lift in its shaft, facing the lobby, out of use like the one upstairs.
      against({ b, glow: g, sign }, W / 2 - 4.31, -2.2, -Math.PI / 2, (k) => deadLift(k, 0, 0));
      b.box(1.6, 0.35, 0.05, -W / 2 + 7.03, 2.3, -7.8, '#2f5a98', 0, Math.PI / 2, 0);
      // The lock box on the office wall.
      b.box(0.5, 0.6, 0.15, -W / 2 + 5.4, 1.4, -5.6, '#5a5e66');
      // Tube lights over the parking.
      for (const y of [14, 20, 26, 32]) {
        g.box(1.4, 0.06, 0.1, -5, 3.12, -y, '#e8f0ff');
        g.box(1.4, 0.06, 0.1, 5, 3.12, -y, '#e8f0ff');
      }
      exitSign(b, g, 0, 2.4, -D + 0.1);
      return;
    }
    if (layout === 'flat') {
      // Raj's flat: wooden bedroom floor, marble hall, checked kitchen tiles, the entry by the front door.
      for (let x = 0; x < W; x += 1) for (let y = 0; y < D; y += 1) {
        const kitchen = x >= W - 3 && y >= 6 && y < 14;
        b.surface = y < 6 ? Surf.Wood : Surf.Tile;
        const col = y < 6 ? (x % 2 ? '#7a5a3e' : '#71533a')
          : kitchen ? ((x + y) % 2 ? '#e6e2da' : '#3a3c42')
          : y < 14 ? ((x + y) % 2 ? '#d2cab8' : '#c8bfac')
          : '#b8ae9c';
        b.box(1, 0.05, 1, -W / 2 + x + 0.5, -0.025, -(y + 0.5), col);
      }
      const paint = PAINTS.flat!;
      // Side walls, with windows on the right where the police lights come in.
      paintedWall(b, paint, 0.3, 3, D, -W / 2 - 0.15, -D / 2);
      for (const [y0, y1] of [[0, 2.8], [5.2, 9.6], [12.4, D]] as Array<[number, number]>) paintedWall(b, paint, 0.3, 3, y1 - y0, W / 2 + 0.15, -(y0 + y1) / 2);
      for (const y of [4, 11]) {
        paintedWall(b, paint, 0.3, 0.9, 2.4, W / 2 + 0.15, -y);
        paintedWall(b, paint, 0.3, 3, 2.4, W / 2 + 0.15, -y, 2.4);
        g.box(0.06, 1.5, 2.4, W / 2 + 0.2, 1.65, -y, '#1a2a4a');
        // Its frame and bars, and curtains pulled half across, in folds.
        for (const s2 of [-1, 0, 1]) b.box(0.07, 1.5, 0.05, W / 2 + 0.12, 1.65, -y + s2 * 1.17, '#e2d8bc');
        for (const v of [0.93, 2.37]) b.box(0.09, 0.06, 2.4, W / 2 + 0.11, v, -y, '#e2d8bc');
        for (let i = 1; i < 6; i++) b.box(0.02, 0.02, 2.3, W / 2 + 0.16, 0.92 + i * 0.245, -y, '#3a3e44');
        b.tube([[W / 2 - 0.09, 2.52, -y - 1.4], [W / 2 - 0.09, 2.52, -y + 1.4]], 0.018, '#c8a050', 0, 6);
        for (const s2 of [-1, 1]) for (let i = 0; i < 6; i++) b.box(0.05 + (i % 2) * 0.03, 1.72, 0.1, W / 2 - 0.09, 1.65, -y + s2 * (1.28 - i * 0.09), i % 2 ? '#8a3f4a' : '#7a3540');
      }
      // Front wall low, so the camera sees in; the back wall has the front door.
      paintedWall(b, paint, W + 0.6, 1, 0.3, 0, 0.15);
      for (const s2 of [-1, 1]) paintedWall(b, paint, W / 2 - 1, 3, 0.3, s2 * (W / 4 + 0.5), -D - 0.15);
      paintedWall(b, paint, 2, 3, 0.3, 0, -D - 0.15, 2.4);
      // The front door hangs open, a marigold toran over it, the nameplate beside it.
      b.box(0.08, 2.3, 1.0, -0.5, 1.15, -D + 0.45, '#6a4a32', 0, 0.9, 0);
      for (let i = 0; i < 9; i++) b.blob(0.07, -0.9 + i * 0.22, 2.35 - Math.sin((i / 8) * Math.PI) * 0.12, -D + 0.05, i % 2 ? '#f2a020' : '#e0701a');
      b.box(0.5, 0.18, 0.04, 1.4, 1.6, -D + 0.02, '#c8a050');
      // Rugs, Lara's mattress on the bedroom floor, photo frames. (No ceiling fan: the camera looks down through the ceiling.)
      b.box(2.6, 0.02, 1.6, 0.6, 0.01, -4.6, '#8a3f4a');
      b.box(3.2, 0.02, 2.2, -2, 0.01, -9.6, '#3f6a5a');
      b.box(0.9, 0.16, 1.8, W / 2 - 2.6, 0.08, -4.4, '#e8d8b8');
      b.box(0.6, 0.06, 0.4, W / 2 - 2.6, 0.18, -3.7, '#f0a0b0');
      for (let i = 0; i < 3; i++) b.box(0.04, 0.5, 0.4, -W / 2 + 0.02, 1.8, -7.4 - i * 0.6, ['#c8a050', '#8a5a3c', '#3f6aa8'][i]!);
      g.box(0.6, 0.06, 0.06, 0, 2.95, -2.5, '#fff1c4');
      exitSign(b, g, 0, 2.4, -D + 0.1);
      return;
    }
    if (layout === 'stairwell') {
      // Concrete landings, painted walls with a dark band at shoulder height, flats' doors on both sides.
      for (let x = 0; x < W; x += 1) for (let y = 0; y < D; y += 1) {
        b.box(1, 0.05, 1, -W / 2 + x + 0.5, -0.025, -(y + 0.5), (x * 3 + y * 7) % 5 < 2 ? '#8e8a82' : '#86827a');
      }
      for (const s2 of [-1, 1]) {
        paintedWall(b, PAINTS.stairwell!, 0.3, 3.2, D, s2 * (W / 2 + 0.15), -D / 2);
      }
      for (const s2 of [-1, 1]) paintedWall(b, PAINTS.stairwell!, W / 2 - 1, 3.2, 0.3, s2 * (W / 4 + 0.5), -D - 0.15);
      paintedWall(b, PAINTS.stairwell!, 2, 3.2, 0.3, 0, -D - 0.15, 2.5);
      for (const s2 of [-1, 1]) paintedWall(b, PAINTS.stairwell!, W / 2 - 0.9, 1, 0.3, s2 * (W / 4 + 0.75), 0.15);
      // Doors of the flats on each landing, some left open, nameplates and torans.
      let k = 0;
      for (const y of [2.5, 6, 14, 17.5, 26, 29.5]) {
        for (const s2 of [-1, 1]) {
          k++;
          const x = s2 * (W / 2 - 0.05);
          const open = k % 3 === 0;
          b.box(0.08, 2.2, 1.0, x - s2 * (open ? 0.4 : 0), 1.1, -y - (open ? 0.4 : 0), k % 2 ? '#6a4a32' : '#7a2f2a', 0, open ? 0.9 : 0, 0);
          b.box(0.04, 0.12, 0.36, x - s2 * 0.04, 1.75, -y + 0.75, '#c8a050');
          if (k % 2) for (let i = 0; i < 5; i++) b.blob(0.05, x - s2 * 0.06, 2.25, -y - 0.4 + i * 0.2, i % 2 ? '#f2a020' : '#e0701a');
          if (open) g.box(0.03, 1.8, 0.5, x + s2 * 0.02, 1.0, -y + 0.1, '#3a4a6a');
        }
      }
      // The lift on the middle landing, under maintenance: board, tape, a cone and the lift man's tools.
      against({ b, glow: g, sign }, -W / 2 + 0.01, -15.6, Math.PI / 2, (k) => deadLift(k, 0, 0));
      // Floor numbers painted by each flight.
      for (const [y, n] of [[7.4, 3], [19, 2], [30.2, 1]] as Array<[number, number]>) {
        for (let i = 0; i < n; i++) b.box(0.04, 0.5, 0.12, W / 2 - 0.02, 2.2, -y + i * 0.2, '#c8281f');
      }
      // Patches of damp and peeling paint.
      for (let i = 0; i < 8; i++) b.box(0.03, 0.4 + (i % 3) * 0.3, 0.6 + (i % 2) * 0.5, (i % 2 ? 1 : -1) * (W / 2 - 0.01), 2.3 - (i % 3) * 0.3, -3 - i * 3.9, '#a89c80');
      exitSign(b, g, 0, 2.4, -D + 0.1);
      return;
    }
    if (layout === 'roadblock') {
      // Four-lane highway: asphalt, lane dashes, shoulders, and fields beyond the edges.
      b.box(W + 60, 0.02, D + 60, 0, -0.06, -D / 2, '#3b4a32');
      for (let x = 0; x < W; x += 2) for (let y = 0; y < D; y += 2) {
        b.box(2, 0.05, 2, -W / 2 + x + 1, -0.025, -(y + 1), ((x * 7 + y * 13) % 5) < 2 ? '#3a3b40' : '#36373c');
      }
      for (const x of [-W / 2 + 5.4, W / 2 - 5.4]) for (let y = 1; y < D; y += 6) b.box(0.15, 0.01, 3, x, 0.006, -y - 1.5, '#e8e4d8');
      for (const s of [-1, 1]) {
        b.box(0.25, 0.01, D, s * (W / 2 - 0.6), 0.006, -D / 2, '#f2c230');
        // Crash barrier along the edge.
        for (let y = 0; y < D; y += 3) b.box(0.12, 0.7, 0.12, s * (W / 2 + 0.2), 0.35, -y, '#9aa0a6');
        b.box(0.08, 0.3, D, s * (W / 2 + 0.2), 0.6, -D / 2, '#c9ced4');
      }
      // A pile of tyres still burning on the tarmac far ahead, and a toppled sign board.
      for (const [tx, tz, ty] of [[3.6, -D + 2.6, 0.12], [4.3, -D + 3.1, 0.12], [3.9, -D + 3.0, 0.36]] as Array<[number, number, number]>) {
        b.add(new THREE.TorusGeometry(0.34, 0.13, 6, 12), '#161616', tx, ty, tz, Math.PI / 2, 0, 0);
      }
      this.fires.blaze(3.95, 0.3, -D + 2.9, 1.7, 0.42);
      b.box(3, 1.2, 0.1, -W / 2 + 2, 0.3, -D + 6, '#1f8a4f', -1.2, 0.3, 0);
      this.parkedRig(b, 0, 4.2);
      roadblockDressing(b, g, W, D, this.world.shelves, (x, y, r) => this.world.blocked(x + W / 2, y, r));
      return;
    }
    // Outdoors: asphalt or yard, and the highway or the camp road in front.
    const yard = layout === 'gates' || layout === 'camp';
    for (let x = 0; x < W; x += 2) for (let y = 0; y < D; y += 2) {
      const n = ((x * 13 + y * 7) % 5) / 5;
      const col = yard ? (n < 0.4 ? '#6b5a44' : n < 0.8 ? '#735f47' : '#66553f') : n < 0.5 ? '#3c3d42' : '#38393e';
      if (yard) b.surface = Surf.Sand;
      b.box(2, 0.05, 2, -W / 2 + x + 1, -0.025, -(y + 1), col);
      b.surface = Surf.Generic;
    }
    // Ground beyond the edges, so the view never ends in black.
    b.box(W + 60, 0.02, D + 60, 0, -0.06, -D / 2, yard ? '#4c4232' : '#3b4a32');
    if (!yard) {
      // Forecourt markings and the highway at the front.
      for (const x of [-9, -3, 3, 9]) b.box(0.1, 0.01, 6, x, 0.006, -11, '#e8e4d8');
      forecourtDetail(b, W);
      b.box(W + 60, 0.03, 6, 0, -0.01, 2.2, '#2e2f33');
      for (let x = -W / 2 - 28; x < W / 2 + 28; x += 6) b.box(3, 0.01, 0.15, x, 0.012, 2.2, '#e8e4d8');
      // Hedge and a low wall round the back and sides.
      for (const s of [-1, 1]) b.box(0.6, 0.9, D, s * (W / 2 + 0.3), 0.45, -D / 2, '#3e5a34');
      b.box(W + 1, 0.9, 0.6, 0, 0.45, -D - 0.3, '#3e5a34');
      // Canopy frame over the pumps: beams only, so the camera sees under it, with lit strips.
      for (const x of [-9, 9]) b.box(0.3, 0.4, 7, x, 4.6, -11, '#e6e2da');
      // Cross beams sit 2 cm under the side beams and stop short of their outer faces, so no faces share a plane.
      for (const z of [-8, -14]) b.box(18.26, 0.4, 0.3, 0, 4.58, z, '#e6e2da');
      for (const z of [-8, -14]) g.box(18, 0.08, 0.12, 0, 4.38, z, '#f4f8ff');
      // A tall price board on a pole, blank.
      b.box(0.3, 6, 0.3, W / 2 - 1.5, 3, -1.5, '#9aa0a8');
      b.box(1.6, 2.4, 0.2, W / 2 - 1.5, 6.4, -1.5, '#2a2f38');
      g.box(1.3, 0.3, 0.05, W / 2 - 1.5, 7.2, -1.38, '#ffb02e');
      this.parkedRig(b, -4.5, 2.4);
      return;
    }
    // Camp gates: chain-link fence round the yard, the camp gate and towers at the front.
    const posts = new Set<string>();
    const fence = (x0: number, z0: number, x1: number, z1: number): void => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(len / 2.5));
      for (let i = 0; i <= n; i++) {
        const px = x0 + ((x1 - x0) * i) / n;
        const pz = z0 + ((z1 - z0) * i) / n;
        // Fences meet at corners: one post there, not two in the same place.
        const key = `${px.toFixed(2)},${pz.toFixed(2)}`;
        if (posts.has(key)) continue;
        posts.add(key);
        b.box(0.1, 2.4, 0.1, px, 1.2, pz, '#6f747a');
      }
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const ry = Math.atan2(x1 - x0, z1 - z0);
      b.box(0.03, 2.0, len, cx, 1.2, cz, '#8f969c', 0, ry, 0);
      b.box(0.05, 0.05, len, cx, 2.45, cz, '#4a4e54', 0, ry, 0);
    };
    fence(-W / 2, 0, -W / 2, -D);
    fence(W / 2, 0, W / 2, -D);
    fence(-W / 2, -D, W / 2, -D);
    // Camp wall and the steel gate behind the exit, kept low so the camera sees over them.
    for (const sx of [-1, 1]) {
      b.box(W / 2 - 2.5, 1.4, 0.6, sx * (W / 4 + 1.25), 0.7, 0.6, '#8d8676');
      b.box(1.2, 1.9, 1.2, sx * 3.0, 0.95, 0.7, '#7d7666');
    }
    b.box(4.6, 1.3, 0.2, 0, 0.65, 0.75, '#5a6a56');
    for (let x = -2; x <= 2; x += 0.5) b.box(0.06, 1.3, 0.24, x, 0.65, 0.72, '#3e4a3c');
    // Floodlight masts at the back corners: dark until the generator runs.
    for (const sx of [-1, 1]) {
      b.box(0.3, 7, 0.3, sx * (W / 2 - 1), 3.5, -D + 1, '#5a5448');
      b.box(1.2, 0.5, 0.4, sx * (W / 2 - 1), 7.1, -D + 1.2, '#2a2a2e');
    }
    // Barbed wire coil on top of the wall.
    for (let x = -W / 2 + 1; x < W / 2 - 1; x += 0.7) if (Math.abs(x) > 2.6) b.box(0.5, 0.18, 0.5, x, 1.5, 0.6, '#9aa0a6', 0, x, 0.5);
    if (layout === 'camp') {
      this.dressCamp(b, g, W, D);
      return;
    }
    this.parkedRig(b, -W / 2 + 4.5, -3.5);
    // Oil drums with fires in them, the only light in the yard.
    for (const t of this.world.things) {
      if (t.kind !== 'drum') continue;
      b.cylinder(0.4, 0.9, t.x - W / 2, 0.45, -t.y, '#3d4a3a', 14);
      this.fires.blaze(t.x - W / 2, 0.82, -t.y, 1.15, 0.18);
    }
  }

  /**
   * Ground for the places explored by day. The temple: worn stone flags, steps up from the road and
   * a drop into the valley mist on the left. The falls: grass and gravel, a cliff at the back with
   * the water coming down. The shore: sand (or a mud bank on a river, rock on the headland) running
   * into the water.
   */
  private buildOpenGround(b: GeoBuilder, g: GeoBuilder, W: number, D: number): void {
    const L = this.world.level;
    const layout = L.layout;
    const shore = L.shore ?? 'sea';
    const ground = layout === 'temple' ? ['#8a8274', '#827a6c', '#8e8678'] : layout === 'falls' ? ['#5f7044', '#667a4a', '#586a40']
      : shore === 'river' ? ['#7a6a50', '#746448', '#806e54'] : shore === 'lighthouse' ? ['#6e6a62', '#66625a', '#74706a'] : ['#d8c49a', '#d2bd92', '#dccaa2'];
    const surf = layout === 'temple' ? Surf.Concrete : layout === 'falls' || shore === 'lighthouse' ? Surf.Grass : Surf.Sand;
    b.surface = surf;
    if (layout === 'temple') {
      // Worn flagstones with dark joints between them, each a slightly different stone.
      b.box(W, 0.04, D, 0, -0.03, -D / 2, '#5a554c');
      for (let x = 0; x < W; x += 1.5) for (let y = 0; y < D; y += 1.5) {
        const h = hash2(x, y);
        b.box(1.44, 0.05, 1.44, -W / 2 + x + 0.75, -0.02 + h * 0.008, -(y + 0.75), ground[Math.floor(h * 3)]!);
      }
    } else {
      const sheet = noiseGround(W, D, ground, layout === 'falls' ? '#7a7a5c' : shore === 'lighthouse' ? '#6e6a5a' : null);
      b.addBuilt(sheet, new THREE.Matrix4().makeTranslation(0, 0, -D / 2));
      sheet.dispose();
    }
    if (layout === 'falls' || shore === 'lighthouse') this.dressMeadow(b, W, D);
    // The world beyond the edges: hills, fields or beach, so the view never ends in black.
    b.surface = layout === 'shore' && shore === 'sea' ? Surf.Sand : Surf.Grass;
    b.box(W + 80, 0.02, D + 80, 0, -0.07, -D / 2, layout === 'shore' && shore === 'sea' ? '#cdb88c' : layout === 'temple' ? '#56603e' : '#4e5e38');
    b.surface = Surf.Asphalt;
    // The road at the front, where the SUV waits.
    b.box(W + 80, 0.03, 6, 0, -0.01, 2.6, '#34353a');
    for (let x = -W / 2 - 36; x < W / 2 + 36; x += 6) b.box(3, 0.01, 0.15, x, 0.012, 2.6, '#e8e4d8');
    b.surface = 0;
    this.parkedRig(b, -W / 2 + 5, 2.6);
    if (layout === 'temple') {
      // Steps up from the road, the courtyard wall, and the drop on the left with railings.
      for (let i = 0; i < 4; i++) b.box(8, 0.15, 0.5, 0, 0.075 + i * 0.0, -1.2 - i * 0.5, i % 2 ? '#9a9284' : '#a29a8c');
      for (const sx of [-1, 1]) b.box(0.5, 1.1, D - 4, sx * (W / 2 + 0.25), 0.55, -D / 2 - 2, '#b8ad98');
      b.box(W + 1, 1.1, 0.5, 0, 0.55, -D - 0.25, '#b8ad98');
      for (let y = 4; y < D; y += 2.2) b.box(0.1, 0.9, 0.1, -W / 2 - 0.25, 1.55, -y, '#c8c0b0');
      // Marigold garlands strung between the bell posts, saffron flags on the wall.
      for (const y of [11, 16, 21]) b.box(5.2, 0.06, 0.06, 0, 2.15, -y, '#f0a020');
      for (let x = -W / 2 + 2; x < W / 2; x += 3) b.box(0.5, 0.35, 0.02, x, 1.4, -D + 0.02, '#e86a1a', 0, 0, 0.1);
      // Mist in the valley below the railings.
      b.box(30, 0.02, D + 40, -W / 2 - 16, -2, -D / 2, '#c8ccd0');
      return;
    }
    if (layout === 'falls') {
      // The cliff at the back: basalt in lava layers, ferns on its ledges and forest on top, darker
      // where the falls (falls.ts) have run over it.
      const cliff = new GeoBuilder();
      ghatCliff(cliff, new Rng(L.depth * 13 + 5), -1, 0, W + 34);
      const rock = cliff.build();
      b.addBuilt(rock, new THREE.Matrix4().makeRotationY(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(-(W + 34) / 2, 0, -D - 0.5)));
      rock.dispose();
      b.surface = Surf.Rock;
      for (const [x, w] of FALL_SHEETS) wetRock(b, x, w, 13.4, -D - 0.15);
      b.surface = Surf.Generic;
      this.falls = new Falls({ sheets: FALL_SHEETS, height: 13.6, throwOut: 1.1, rainbow: true });
      this.falls.mesh.position.set(0, 0, -D + 0.1);
      this.scene.add(this.falls.mesh);
      this.waterGeo = waterStrip(-7, 7, -D + 0.4, -D + 5.6, 0.03, '#3f6f7c', false);
      // Rocks round the pool's rim.
      for (let i = 0; i < 9; i++) b.rock(0.45 + (i % 3) * 0.15, -7.4 + i * 1.85, 0.12, -D + 5.7 + (i % 2) * 0.2, i % 2 ? '#5a5c56' : '#4e504a', 0.55, i);
      // A railing along the right, where the valley drops away.
      for (let y = 2; y < D - 4; y += 2) b.box(0.1, 0.9, 0.1, W / 2 + 0.2, 0.45, -y, '#c8c0b0');
      b.box(0.08, 0.08, D - 4, W / 2 + 0.2, 0.9, -(D - 4) / 2 - 2, '#d8d0c0');
      return;
    }
    // The shore: moving water to the horizon at the back. The shader washes waves up the sand
    // and back with a line of foam, and breakers roll in further out; a river runs calmer.
    const water = shore === 'river' ? '#4f6656' : '#2f7590';
    const z0 = -D + 4.6;
    const sea = waterStrip(0, 90, -W / 2 - 60, W / 2 + 60, 0.02, water, shore !== 'river').rotateY(Math.PI / 2);
    sea.translate(0, 0, z0);
    this.waterGeo = sea;
    // Wet, darker sand where the waves reach.
    b.surface = Surf.Sand;
    if (shore === 'sea') b.box(W + 80, 0.012, 3.2, 0, -0.004, z0 + 0.6, '#b8a47c');
    b.surface = 0;
    if (shore === 'river') {
      // A ghat: broad stone steps down to the water, and the far bank.
      for (let i = 0; i < 4; i++) b.box(10, 0.2, 0.7, W / 2 - 7, 0.1 - i * 0.05, -D + 6.5 - i * 0.7, i % 2 ? '#9a9284' : '#a8a092');
      b.box(W + 80, 1.2, 10, 0, 0.3, -D - 30, '#5a6a3e');
    }
    if (shore === 'lighthouse') {
      // Black basalt along the headland's edge, the sea breaking white against it.
      for (let i = 0; i < 16; i++) {
        const x = -W / 2 + 1 + i * 1.75 + Math.sin(i * 2.1) * 0.4;
        const r = 0.6 + ((i * 7) % 5) * 0.12;
        b.rock(r, x, 0.1, z0 - 0.2 - (i % 3) * 0.7, i % 2 ? '#3e3d3a' : '#4a4844', 0.6, i, i);
        if (i % 2 === 0) g.rock(r * 0.5, x + 0.3, 0.05, z0 - 0.9 - (i % 3) * 0.7, '#e8f0f0', 0.25, i + 40);
      }
    }
  }

  /**
   * Tall grass, wild flowers and flowering bushes, thickest along the edges and round whatever
   * stands there, so the middle stays easy to read; and butterflies over the flowers.
   */
  private dressMeadow(b: GeoBuilder, W: number, D: number): void {
    const fw = this.world;
    const rng = new Rng(W * 7 + D);
    const was = b.surface;
    b.surface = 0;
    const flowers: Array<[number, number]> = [];
    const patches = GeoBuilder.leafFine ? 34 : 12;
    for (let i = 0; i < patches; i++) {
      const edge = i % 3 !== 0;
      const x = edge ? (i % 2 ? rng.range(0.4, 3) : rng.range(W - 3, W - 0.4)) : rng.range(2, W - 2);
      const y = rng.range(1.5, D - 7);
      if (fw.blocked(x, y, 0.5)) continue;
      const cx = x - W / 2;
      verge(b, rng, cx - 1.1, cx + 1.1, -y - 1.1, -y + 1.1, GeoBuilder.leafFine ? 9 : 5);
      if (edge && i % 4 === 1) shrub(b, rng, cx + (i % 2 ? -1.2 : 1.2), -y, rng.range(0.7, 1.1));
      flowers.push([cx, -y]);
    }
    b.surface = was;
    if (!GeoBuilder.leafFine || flowers.length === 0) return;
    this.butterflies = new Butterflies();
    this.butterflies.scatter(flowers);
    this.butterflies.setCount(Math.min(BUTTERFLIES, flowers.length));
    this.butterflies.size = 0.5;
    this.scene.add(this.butterflies.mesh);
  }

  /**
   * Inside the camp: string bulbs down the lane, the radio mast, the notice board by the gate, the
   * mess tent's cooking pot and water tank, the medical tent's sign, washing lines between the tents,
   * and a trodden path. The tents, fires, truck, SUV and people are blockers drawn by kind.
   */
  private dressCamp(b: GeoBuilder, g: GeoBuilder, W: number, D: number): void {
    const ox = -W / 2;
    // A trodden mud path down the middle, with the motor pool's tyre ruts in it and puddles.
    for (let y = 1; y < D - 1; y += 2) b.box(3.2, 0.012, 2, Math.sin(y * 0.3) * 0.3, 0.006, -y - 1, y % 4 ? '#5d4c38' : '#59493a');
    for (const s of [-1, 1]) for (let y = 1; y < D - 3; y += 1.5) b.box(0.32, 0.016, 1.6, s * 0.8 + Math.sin(y * 0.3) * 0.3, 0.008, -y - 0.75, '#4a3c2c', 0, Math.cos(y * 0.3) * 0.09, 0);
    for (const [px, py, r] of [[0.9, 7.5, 0.7], [-1.2, 16, 0.9], [0.4, 24.5, 0.6], [-ox - 7, 26, 0.8], [ox + 8.5, 5.5, 0.6]] as Array<[number, number, number]>) {
      b.add(new THREE.CircleGeometry(r, 14), '#6a7480', px, 0.018, -py, -Math.PI / 2);
      b.add(new THREE.RingGeometry(r, r + 0.18, 14), '#3f3326', px, 0.017, -py, -Math.PI / 2);
    }
    // Grass that survives along the fences, where nobody walks, in tufts.
    b.surface = Surf.Grass;
    for (const s of [-1, 1]) b.box(1.4, 0.014, D - 1, s * (W / 2 - 0.75), 0.007, -D / 2, '#4d5a33');
    b.box(W - 3, 0.014, 1.2, 0, 0.007, -D + 0.65, '#4d5a33');
    b.surface = Surf.Generic;
    for (let i = 0; i < 46; i++) {
      const s = i % 2 ? 1 : -1;
      const tx = s * (W / 2 - 0.3 - ((i * 37) % 11) * 0.11);
      const ty = 1.5 + ((i * 53) % 97) * ((D - 3) / 97);
      for (let k = 0; k < 3; k++) b.box(0.03, 0.28 + k * 0.06, 0.03, tx + (k - 1) * 0.07, 0.14, -ty + (k - 1) * 0.05, k === 1 ? '#6a7a3e' : '#56663a', (k - 1) * 0.35, 0, (k - 1) * 0.3);
    }
    // Duckboards of pallet slats laid at the tent doors, out of the mud.
    for (const x of [4.2, W - 4.2]) for (const y of [10, 15.5, 21]) {
      const s = x < W / 2 ? 1 : -1;
      const dx = ox + x + s * 2.25;
      for (let k = 0; k < 5; k++) b.box(0.16, 0.05, 1.1, dx + (k - 2) * 0.2, 0.025, -y, k % 2 ? '#8a7454' : '#7d6848');
    }
    // String bulbs on bamboo poles both sides of the lane.
    for (const s of [-1, 1]) {
      const x = s * 6.6;
      for (let y = 4; y <= D - 8; y += 6) b.box(0.1, 3, 0.1, x, 1.5, -y, '#8a7a52');
      b.box(0.02, 0.02, D - 12, x, 2.85, -(D - 4) / 2 - 2, '#2a2a2a');
      for (let y = 4.5; y < D - 8; y += 1.1) g.box(0.09, 0.12, 0.09, x, 2.74, -y, (Math.floor(y) % 3) ? '#ffd890' : '#ffb860');
    }
    // Radio mast in the far left corner: four legs leaning in, cross braces, a red light on top.
    const mx = ox + 2.4;
    const mz = -(D - 2.4);
    const H = 12;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as Array<[number, number]>) {
      b.box(0.08, H, 0.08, mx + dx * 0.4, H / 2, mz + dz * 0.4, '#a8acb2', dz * 0.05, 0, -dx * 0.05);
    }
    for (let y = 1; y < H; y += 1.5) {
      const k = 0.7 * (1 - (y / H) * 0.6);
      b.box(k * 1.1, 0.05, 0.05, mx, y, mz - k * 0.55, '#c8ccd2', 0, 0, 0.6);
      b.box(k * 1.1, 0.05, 0.05, mx, y, mz + k * 0.55, '#c8ccd2', 0, 0, -0.6);
    }
    b.box(1.6, 0.06, 0.06, mx, H - 0.6, mz, '#d8dce2');
    b.box(0.06, 0.06, 1.2, mx, H - 1.2, mz, '#d8dce2');
    g.box(0.18, 0.18, 0.18, mx, H + 0.1, mz, '#ff2a1a');
    // A radio hut at its foot.
    b.box(1.8, 2, 1.6, mx + 2, 1, mz + 0.2, '#6a7258');
    g.box(0.5, 0.35, 0.05, mx + 2, 1.3, mz + 1.02, '#ffd48a');
    // The notice board by the gate, papers pinned all over it.
    const nx = -4.5;
    const nz = -3.2;
    for (const s of [-1, 1]) b.box(0.1, 2.2, 0.1, nx + s * 0.9, 1.1, nz, '#6b5434');
    b.box(2, 1.2, 0.08, nx, 1.5, nz, '#8a6a42');
    for (let i = 0; i < 9; i++) b.box(0.32, 0.4, 0.02, nx - 0.75 + (i % 4) * 0.5, 1.2 + Math.floor(i / 4) * 0.42 + (i % 2) * 0.05, nz + 0.05, i === 0 ? '#ffd23a' : '#ece6d8', 0, 0, (i % 3 - 1) * 0.08);
    // Mess tent: the big pot on a wood fire in front, and the water tank beside it.
    const by = CAMP_BACK_TENT_Y(D);
    const messX = -6;
    b.cylinder(0.55, 0.6, messX, 0.5, -(by - 3.2), '#3a3c40', 12, 0.6);
    for (let i = 0; i < 5; i++) b.box(0.08, 0.08, 0.9, messX + Math.cos(i * 1.26) * 0.3, 0.08, -(by - 3.2) + Math.sin(i * 1.26) * 0.3, '#5a3a20', 0, i * 1.26, 0);
    this.fires.blaze(messX, 0.1, -(by - 3.2), 0.6, 0.3);
    b.cylinder(0.9, 2.2, messX - 3.6, 1.1, -(by - 2.6), '#2c5a8a', 12);
    // Plastic chairs and a table set out by the mess.
    for (let i = 0; i < 4; i++) plasticChair(b, messX + 2.2 + (i % 2) * 0.7, -(by - 3.6 - Math.floor(i / 2) * 0.8), i < 2 ? 0.2 : Math.PI, i % 2 ? '#d8d4ca' : '#c8552e');
    // Medical tent (its cross is on the tent): stretchers laid out beside it.
    const medX = 6;
    for (let i = 0; i < 3; i++) b.box(0.7, 0.4, 1.9, medX + 3.2, 0.2, -(by - 1 - i * 1.0) + 0.5, '#8a8f96');
    // Washing lines between the tents, with clothes drying.
    const cloth = ['#c8281f', '#2e6fb7', '#f2c230', '#e8e4da', '#3f9e5a', '#e0602a'];
    for (const x of [ox + 4.2, ox + W - 4.2]) {
      for (const y of [12.75, 18.25]) {
        b.box(2.8, 0.02, 0.02, x, 1.9, -y, '#cfcfcf');
        for (let i = 0; i < 4; i++) b.box(0.4, 0.55, 0.02, x - 1 + i * 0.65, 1.62, -y, cloth[(i + Math.round(y)) % cloth.length]!);
      }
    }
    // Sandbags and crates stacked at the tent corners.
    for (let i = 0; i < 6; i++) b.box(0.6, 0.5, 0.6, ox + (i % 2 ? W - 6.4 : 6.4), 0.25, -(8 + i * 3), '#6f5a3a');
  }

  /**
   * A survivor going about their day: standing about in the camp's crowd mesh, shifting their
   * weight, breathing, looking round (they used to be baked in as still statues).
   */
  private bakePerson(b: GeoBuilder, cx: number, cz: number, seed: number): void {
    const rng = new Rng(seed + 11);
    const base = [LOOKS.auntie, LOOKS.student, LOOKS.rider, LOOKS.guard][seed % 4] as Look;
    const shirts = ['#7a3f8a', '#2f8a6a', '#c8681f', '#3d5a6e', '#8a2a2a', '#d8c8a8', '#4a6a9a'];
    const look: Look = { ...base, top: shirts[rng.int(0, shirts.length)]!, rightArm: true, wear: 0.5, extras: (base.extras ?? []).filter((e) => e !== 'armband') };
    if (this.peopleB) {
      this.peopleB.add(new Figure(look, this.mat, undefined, 'crowd'), cx, cz, rng.range(0, Math.PI * 2), { mode: CrowdMode.Idle, seed: rng.range(0, 1) });
      return;
    }
    const f = new Figure(look, this.mat, undefined, true);
    f.pose({ phase: rng.range(0, 6), stride: 0, time: rng.range(0, 10), lean: rng.range(-0.05, 0.12), tilt: rng.range(-0.15, 0.15) });
    // Arms down and relaxed: anyone with arms out reads as one of the infected from up here.
    f.armL.rotation.set(0.05, 0, 0.12);
    f.armR.rotation.set(0.05, 0, -0.12);
    f.foreL.rotation.x = -0.25;
    f.foreR.rotation.x = rng.chance(0.4) ? -1.2 : -0.25;
    bakeFigure(f, b, cx, cz, rng.range(0, Math.PI * 2));
  }

  /** Raj's SUV parked at the edge, with the family inside. */
  private parkedRig(_b: GeoBuilder, x: number, z: number, ry = Math.PI / 2, empty = false): void {
    if (this.rig) {
      this.scene.remove(this.rig);
      this.rig.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
    }
    this.rig = new THREE.Group();
    const body = new THREE.Mesh(playerVehicleGeo('rig', this.paint), this.mat);
    body.castShadow = true;
    this.rig.add(body);
    // Tanvi, Lara and Sheru wait inside; Raj is the one out on foot.
    const seats = seatFamily(this.rig, this.mat);
    seats.survivors.forEach((s, i) => (s.visible = i < this.survivors));
    const driver = this.rig.children[1];
    if (driver) driver.visible = false;
    // Still in the parking at home: the family is on foot, nobody in the seats yet.
    if (empty) {
      for (const c of this.rig.children.slice(1)) c.visible = false;
      // Behind the building: the government staff bay where Colonel Rathod left his SUV.
      this.rig.add(govtSign());
    }
    this.rig.rotation.y = ry;
    this.rig.position.set(x, 0, z);
    this.scene.add(this.rig);
    // Inside the camp the SUV only stands in the motor pool; everywhere else they leave in it.
    if (this.world.level.layout === 'camp') return;
    this.ride?.dispose();
    this.ride = new ParkedCar(this.rig, this.mat, this.paint ?? '#5f6a4c', this.world.level.width);
    this.rideSeats = seats.all;
    this.rideHome = empty;
    this.rig.add(this.hazards, this.headlights);
  }

  /** The family's places in the SUV as the level starts: who waits inside, who is on foot. */
  private resetRide(): void {
    const fw = this.world;
    this.leaving.clear();
    this.leftAt = null;
    this.ride?.shutAll();
    this.headMat.opacity = 0;
    const [raj, tanvi, lara, sheru] = this.rideSeats;
    if (this.ride && raj && tanvi && lara && sheru) {
      raj.visible = false;
      tanvi.visible = lara.visible = !this.rideHome;
      // Sheru is out with Raj, except at home, where he hasn't joined them yet.
      sheru.visible = false;
    }
    // Where Raj goes once the level is done.
    if (this.ride && fw.level.layout !== 'gates') fw.way = { out: this.ride.way(SEATS.raj), car: this.ride.box, door: fw.level.layout === 'mall' };
    else if (fw.level.layout === 'gates' && this.genAt) {
      // To the generator, a hand on the panel.
      fw.way = { out: { x: this.genAt[0] + fw.level.width / 2, y: -this.genAt[1] - 0.62, face: Math.PI / 2, board: false }, car: null };
    } else if (fw.level.layout === 'camp') {
      fw.way = { out: { x: fw.level.width / 2, y: fw.level.exitBack ? fw.level.depth - 0.9 : 0.8, face: null, board: false }, car: null };
    } else if (this.annex) {
      // Out on the landing Raj turns to the stairs; in the lobby he walks on in.
      const [x, y] = fw.level.layout === 'flat' ? [1.75, fw.level.depth + 1.45] : [0.7, fw.level.depth + 2.7];
      fw.way = { out: { x: fw.level.width / 2 + x, y, face: fw.level.layout === 'flat' ? 0 : null, board: false }, car: null, door: true };
    } else fw.way = null;
  }

  /** Everyone who leaves with Raj is in the car or has walked out after him. */
  get allOut(): boolean {
    for (const w of this.leaving.values()) if (w.stage !== 'done') return false;
    return this.leaving.size >= this.leavers().length;
  }

  private leavers(): Array<'tanvi' | 'lara' | 'sheru'> {
    const l = this.world.level.layout;
    if (l === 'stairwell' || l === 'apartment') return ['tanvi', 'lara'];
    if (l === 'flat' || l === 'camp' || l === 'gates') return [];
    return ['sheru'];
  }

  /**
   * One of the others leaving after Raj: they follow his trail as before until they are where he
   * left from, then walk to their own door (or on out behind him). Null until then.
   */
  private leaveWalk(who: 'tanvi' | 'lara' | 'sheru', b: Companion, dt: number): LeaveWalk | null {
    const fw = this.world;
    if (!fw.leave) return null;
    if (!this.leftAt) this.leftAt = { x: fw.leave.x, y: fw.leave.y, alive: true };
    let w = this.leaving.get(who);
    if (!w) {
      if (Math.hypot(b.x - this.leftAt.x, b.y - this.leftAt.y) > 2.7 || !this.leavers().includes(who)) return null;
      const seat = SEATS[who];
      const back = fw.level.exitBack ? 1 : -1;
      const line = fw.level.exitBack ? fw.level.depth : 0;
      const ride = this.ride && fw.level.layout !== 'gates' ? this.ride : null;
      const slot = who === 'tanvi' ? -0.7 : who === 'lara' ? 0.1 : 0.8;
      const out: WayOut = ride ? ride.way(seat) : { x: fw.level.width / 2 + slot - 0.5, y: line + back * 1.6, face: null, board: false };
      const box: CarBox | null = ride ? ride.box : null;
      const from: Point = [b.x, b.y];
      const door: Point = [ride && !fw.way?.door ? b.x : fw.level.width / 2 + slot * 0.6, line + back * 0.45];
      const past = (out.y - line) * back > 0;
      const path = past ? [door, ...routeRound(door, [out.x, out.y], box)] : routeRound(from, [out.x, out.y], box);
      w = new LeaveWalk({ x: b.x, y: b.y, heading: b.heading, speed: b.speed }, path, out, who === 'sheru' ? 5.2 : who === 'lara' ? 3.4 : 3.2);
      this.leaving.set(who, w);
    }
    w.update(dt);
    b.x = w.x;
    b.y = w.y;
    b.heading = w.heading;
    b.speed = w.speed;
    if (w.k > 0 && this.ride) {
      this.ride.setDoor(SEATS[who], doorOpen(w.k));
      if (w.k > 0.86) this.rideSeats[who === 'tanvi' ? 1 : who === 'lara' ? 2 : 3]!.visible = true;
    }
    return w;
  }

  private rig: THREE.Group | null = null;
  /** Survivors riding along, shown in the parked SUV. */
  survivors = 0;

  paint: string | undefined;

  /** One blocker: shelves, walls, cars and the rest, by kind. */
  private buildShelf(b: GeoBuilder, g: GeoBuilder, cx: number, cz: number, hw: number, hh: number, kind: number, sx: number, sy: number): void {
    const seed = Math.abs(Math.floor(sx * 7 + sy * 13));
    if (kind === 37) return; // Handrails are drawn with their flight.
    if (kind === 0) {
      // Grey shelf unit with rows of goods on both faces; some knocked over.
      b.box(hw * 2, 1.9, hh * 2, cx, 0.95, cz, '#7a7f88');
      for (let lvl = 0; lvl < 4; lvl++) {
        const yy = 0.3 + lvl * 0.45;
        // A small lip past the uprights at the ends too, so the board's end isn't flush with the unit's.
        b.box(hw * 2 + 0.12, 0.04, hh * 2 + 0.04, cx, yy - 0.04, cz, '#5a5e66');
        for (let z = -hh + 0.25; z < hh - 0.1; z += 0.5) {
          const k = Math.abs(Math.floor(sx * 7 + sy * 3 + z * 11 + lvl * 5)) % SHELF_GOODS.length;
          if ((k + lvl) % 7 === 0) continue;
          for (const side of [-1, 1]) b.box(0.18, 0.3, 0.4, cx + side * (hw - 0.02), yy + 0.15, cz + z, SHELF_GOODS[k]!);
        }
      }
    } else if (kind === 1) {
      b.box(hw * 2, 0.95, hh * 2, cx, 0.475, cz, '#6a7080');
      b.box(hw * 2 + 0.06, 0.05, hh * 2 + 0.06, cx, 0.97, cz, '#2a2a2e');
      b.box(0.4, 0.3, 0.3, cx - hw * 0.4, 1.12, cz, '#1e2026');
      b.box(0.36, 0.22, 0.03, cx - hw * 0.4, 1.32, cz + 0.12, '#2f4458');
    } else if (kind === 2) {
      // Walls that run along x stand 2 cm taller, so where two walls cross their tops aren't coplanar.
      const wh = hw > hh ? 4.02 : 4;
      b.box(hw * 2, wh, hh * 2, cx, wh / 2, cz, '#8a8e96');
    } else if (kind === 3) {
      // A painted wall. Those that run along x stand 2 cm taller, so where two cross their tops aren't coplanar.
      paintedWall(b, PAINTS[this.world.level.layout] ?? PAINTS.apartment!, hw * 2, hw > hh ? 2.62 : 2.6, hh * 2, cx, cz);
    } else if (kind === 4) {
      const cols = ['#c0392b', '#e8e4d8', '#2c6fb0', '#3d3f44', '#d98e04', '#6a7a5a'];
      car(b, cx, cz, cols[seed % cols.length]!, seed % 2 ? 1 : -1, false, hh * 2 - 0.1, null, seed % 3 === 0 ? 'hatch' : 'sedan');
    } else if (kind === 5) {
      // Fuel dispenser island: kerb, bollards, two pumps with dark displays, hoses.
      dispenserIsland(b, cx, cz, hw, hh);
    } else if (kind === 6) {
      // Sandbags, three rows, staggered.
      for (let row = 0; row < 3; row++) {
        const n = Math.floor((hw * 2) / 0.7);
        for (let i = 0; i < n; i++) {
          const off = row % 2 ? 0.35 : 0;
          const x = cx - hw + 0.35 + i * 0.7 + off;
          if (x > cx + hw - 0.2) continue;
          b.box(0.66, 0.3, hh * 2 - 0.1, x, 0.15 + row * 0.3, cz, (i + row) % 3 ? '#a8946a' : '#9a8660');
        }
      }
    } else if (kind === 7) {
      // A canvas tent. In the camp the rows face the lane and the two big ones at the back face the
      // gate: the mess tent open-sided on poles, the medical tent white with a green cross.
      const lv = this.world.level;
      const camp = lv.layout === 'camp';
      const back = camp && Math.abs(sy - CAMP_BACK_TENT_Y(lv.depth)) < 0.5;
      const ry = camp && !back ? (cx < 0 ? Math.PI / 2 : -Math.PI / 2) : 0;
      const style: TentStyle = back ? (cx < 0 ? 'mess' : 'medical') : camp && seed % 2 ? 'relief' : 'army';
      const turned = Math.abs(ry) > 0.1;
      campTent(b, cx, cz, (turned ? hh : hw) * 2, (turned ? hw : hh) * 2, ry, style, seed);
    } else if (kind === 8) {
      // Sofa or cupboard in a flat.
      const sofa = seed % 2 === 0;
      if (sofa) {
        b.box(hw * 2, 0.45, hh * 2, cx, 0.25, cz, '#7a3f3a');
        b.box(hw * 2, 0.5, 0.2, cx, 0.7, cz - hh + 0.1, '#6a3532');
      } else {
        b.box(hw * 2, 2.0, hh * 2, cx, 1.0, cz, '#8a6a4a');
        b.box(0.04, 1.8, 0.02, cx, 1.0, cz + hh + 0.01, '#5a3f2a');
      }
    } else if (kind === 13) {
      // Double bed, the blanket thrown back, two pillows against the wall.
      b.box(hw * 2 + 0.1, 0.35, hh * 2 + 0.1, cx, 0.18, cz, '#5a3f2a');
      b.box(hw * 2 + 0.1, 0.9, 0.1, cx, 0.45, cz + hh + 0.05, '#4a3220');
      b.box(hw * 2 - 0.1, 0.2, hh * 2 - 0.1, cx, 0.45, cz, '#ece6da');
      for (const s2 of [-1, 1]) b.box(hw * 0.8, 0.14, 0.4, cx + s2 * hw * 0.48, 0.6, cz + hh - 0.35, '#f4f0e6');
      b.box(hw * 2 - 0.05, 0.12, hh * 1.1, cx, 0.6, cz - hh * 0.4, '#3f6aa8', 0.08, 0, 0);
      b.box(hw * 1.2, 0.12, 0.3, cx - hw * 0.3, 0.62, cz + hh * 0.15, '#2f5a98', 0, 0.3, 0.1);
    } else if (kind === 14) {
      // TV on a low cabinet against the wall, the news still playing.
      b.box(hw * 2, 0.5, hh * 2, cx, 0.25, cz, '#4a3628');
      b.box(0.08, 0.75, 1.4, cx - hw + 0.12, 1.0, cz, '#1a1a1c');
      g.box(0.03, 0.62, 1.26, cx - hw + 0.17, 1.0, cz, '#9fc0ff');
      g.box(0.032, 0.1, 1.26, cx - hw + 0.18, 0.74, cz, '#c8281f');
      b.box(0.3, 0.2, 0.3, cx, 0.6, cz + hh - 0.25, '#2a2a2e');
    } else if (kind === 15) {
      // Kitchen counter: granite top, gas stove with a pot, the fridge at the far end.
      b.box(hw * 2, 0.9, hh * 2 - 0.8, cx, 0.45, cz + 0.4, '#d8d2c4');
      b.box(hw * 2 + 0.04, 0.05, hh * 2 - 0.8, cx, 0.92, cz + 0.4, '#3a3a3e');
      b.box(0.5, 0.06, 0.8, cx, 0.98, cz + 1, '#1a1a1c');
      b.cylinder(0.16, 0.22, cx, 1.12, cz + 0.8, '#9aa2aa', 10);
      b.cylinder(0.1, 0.14, cx, 1.06, cz + 1.3, '#b8bcc4', 10);
      b.box(0.08, 0.3, 0.06, cx, 1.05, cz - 0.4, '#c8281f');
      b.box(hw * 2, 1.9, 0.75, cx, 0.95, cz - hh + 0.38, '#e8e8ea');
      b.box(0.04, 0.5, 0.04, cx - hw - 0.01, 1.2, cz - hh + 0.6, '#9aa0a8');
    } else if (kind === 16) {
      // Shoe rack, or a small table with a plant.
      if (hh > 0.4 || hw > 0.4) {
        b.box(hw * 2, 0.6, hh * 2, cx, 0.3, cz, '#6a4a32');
        for (let i = 0; i < 4; i++) b.box(0.14, 0.1, 0.28, cx + (hw > hh ? -hw + 0.25 + i * 0.4 : 0), 0.66, cz + (hw > hh ? 0 : -hh + 0.2 + i * 0.3), SHELF_GOODS[(seed + i) % SHELF_GOODS.length]!);
        b.cylinder(0.16, 0.3, cx, 0.15, cz + (hw > hh ? 0 : hh + 0.3), '#a0522d', 8);
        leafy(b, 0.28, cx, 0.5, cz + (hw > hh ? 0 : hh + 0.3), '#3f7a3a', 1.2);
      } else {
        b.box(hw * 2, 0.55, hh * 2, cx, 0.28, cz, '#6a4a32');
        b.cylinder(0.1, 0.3, cx, 0.7, cz, '#e8d8b8', 8, 0.05);
      }
    } else if (kind === 17) {
      // A flight of stairs, walked straight down: nosing lines and a railing each side.
      const steps = Math.round((hh * 2) / 0.32);
      for (let i = 0; i < steps; i++) {
        const z = cz + hh - (i + 0.5) * ((hh * 2) / steps);
        b.box(hw * 2, 0.03, 0.08, cx, 0.02, z, i % 2 ? '#6a665e' : '#5e5a52');
        b.box(hw * 2, 0.01, 0.2, cx, 0.006, z - 0.12, '#7a766e');
      }
      for (const s2 of [-1, 1]) {
        for (let z = cz - hh; z <= cz + hh; z += 0.7) b.box(0.05, 0.9, 0.05, cx + s2 * hw, 0.45, z, '#5a5e66');
        b.box(0.07, 0.06, hh * 2, cx + s2 * hw, 0.92, cz, '#8a5a3c');
      }
    } else if (kind === 18) {
      // Dining table with four chairs, a plate left out.
      b.box(hw * 2, 0.06, hh * 2, cx, 0.75, cz, '#6a4a32');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.06, 0.72, 0.06, cx + sx * (hw - 0.1), 0.36, cz + sz * (hh - 0.1), '#5a3f2a');
      // Chairs tucked in on the long sides, backs away from the table, each on four legs.
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const chx = cx + sx * hw * 0.5;
        const chz = cz + sz * (hh + 0.28);
        b.box(0.42, 0.05, 0.4, chx, 0.46, chz, '#7a5a3e');
        for (const lx of [-0.17, 0.17]) for (const lz of [-0.16, 0.16]) b.box(0.04, 0.44, 0.04, chx + lx, 0.22, chz + lz, '#5a3f2a');
        b.box(0.42, 0.42, 0.05, chx, 0.7, chz + sz * 0.18, '#7a5a3e');
        for (const lx of [-0.17, 0.17]) b.box(0.05, 0.5, 0.05, chx + lx, 0.72, chz + sz * 0.18, '#5a3f2a');
      }
      // A cloth runner, two plates and a steel jug left from dinner.
      b.box(hw * 1.6, 0.012, 0.3, cx, 0.785, cz, '#b8423a');
      for (const px of [-0.45, 0.45]) b.cylinder(0.15, 0.02, cx + px, 0.8, cz + (px > 0 ? 0.22 : -0.22), '#f4f0e6', 12);
      b.cylinder(0.07, 0.2, cx + 0.05, 0.88, cz, '#b8bec4', 8);
    } else if (kind === 19) {
      // Scooters parked in a row by the pillar, leaning on their stands.
      const rng = new Rng(seed + 3);
      for (let z = cz - hh + 0.4; z <= cz + hh - 0.3; z += 0.8) twoWheeler(b, rng, cx, z, Math.PI / 2 + (sx > this.world.level.width / 2 ? Math.PI : 0), 0.1);
    } else if (kind === 20) {
      // Tanvi's workbench: a vice, a pegboard of tools, an old tyre against it.
      b.box(hw * 2, 0.9, hh * 2, cx, 0.45, cz, '#6a5a44');
      b.box(hw * 2 + 0.05, 0.06, hh * 2 + 0.05, cx, 0.92, cz, '#3a3028');
      b.box(0.05, 1.2, hh * 2, cx + hw, 1.6, cz, '#8a7a5a');
      for (let i = 0; i < 6; i++) b.box(0.04, 0.3, 0.06, cx + hw - 0.04, 1.4 + (i % 2) * 0.4, cz - hh + 0.4 + i * 0.4, ['#c8281f', '#9aa2aa', '#f2c230'][i % 3]!);
      b.box(0.2, 0.18, 0.2, cx, 1.04, cz - hh + 0.4, '#3a3c42');
      b.add(new THREE.TorusGeometry(0.32, 0.12, 6, 12), '#1a1a1c', cx - hw - 0.15, 0.4, cz + hh - 0.4, 0, Math.PI / 2, 0.2);
    } else if (kind === 21) {
      // Raj's SUV, nose to the gate, waiting.
      this.parkedRig(b, cx, cz, 0, true);
    } else if (kind === 9) {
      // Kiosk: shop with a shutter half down and a lit fridge inside.
      b.box(hw * 2, 3, hh * 2, cx, 1.5, cz, '#e6e2da');
      b.box(hw * 2 + 0.3, 0.35, hh * 2 + 0.3, cx, 3.1, cz, '#2f7a4a');
      b.box(hw * 1.4, 1.2, 0.08, cx, 2.2, cz + hh + 0.02, '#8e9399');
      g.box(hw * 1.3, 0.9, 0.05, cx, 1.1, cz + hh + 0.03, '#cfe8ff');
    } else if (kind === 10) {
      // An army truck along the length: cab, canvas-covered bed, proper wheels.
      armyTruck(b, cx, cz, hh * 2, seed, hw);
    } else if (kind === 12) {
      // Concrete median block: weathered grey (a pale block blazed white in the torch beam), road
      // grime up its foot, and black-and-yellow hazard paint on its ends.
      b.box(hw * 2, 0.8, hh * 2, cx, 0.4, cz, '#77736b');
      b.box(hw * 2 + 0.01, 0.18, hh * 2 + 0.01, cx, 0.09, cz, '#4f4c47');
      // The cap stands 1 cm proud of the block: level with it, the two tops z-fought.
      b.box(hw * 2 + 0.02, 0.12, hh * 2 + 0.02, cx, 0.75, cz, '#86827a');
      for (const e of [-1, 1]) for (let k = 0; k < 3; k++) {
        b.box(hw * 2 + 0.02, 0.12, 0.02, cx, 0.2 + k * 0.22, cz + e * (hh + 0.005), k % 2 ? '#1c1c1f' : '#d8aa2a');
      }
    } else if (kind === 22) {
      this.bakePerson(b, cx, cz, seed);
    } else if (kind === 23) {
      // In the motor pool: the family's SUV, Tanvi and Lara sitting in it.
      this.parkedRig(b, cx, cz, 0, false);
    } else if (kind === 24) {
      // Oil drum with a fire in it.
      b.cylinder(0.4, 0.9, cx, 0.45, cz, '#3d4a3a', 10);
      this.fires.blaze(cx, 0.82, cz, 1.15, 0.18);
    } else if (kind === 25) {
      // A Konkan fishing canoe drawn up on the sand, keeled over a little, an oar across it.
      const rng = new Rng(seed * 31 + 7);
      addBoat(b, rng, { ...konkanLook(rng, false), kind: 'canoe', len: hh * 2 - 0.2 }, cx, 0, cz, seed % 2 ? 0 : Math.PI, (seed % 2 ? 1 : -1) * 0.1);
      b.add(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), '#a07a4a', cx + 0.1, 0.75, cz + 0.3, Math.PI / 2, 0.25, 0);
      b.rbox(0.16, 0.03, 0.42, cx + 0.1 + Math.sin(0.25) * 1.1, 0.75, cz + 0.3 + Math.cos(0.25) * 1.1, '#a07a4a', 0.012, 1, 0, 0.25, 0);
    } else if (kind === 26) {
      // A hut with a palm-thatch roof (the keeper's cottage on the headland is whitewashed, with a tiled roof).
      const lh = this.world.level.shore === 'lighthouse';
      const wall = lh ? '#e8e2d4' : '#a88a62';
      b.box(hw * 2, 2.0, hh * 2, cx, 1.0, cz, wall);
      b.add(new THREE.ConeGeometry(Math.max(hw, hh) * 1.55, 1.4, 4), lh ? '#a84a32' : '#8a7a4a', cx, 2.7, cz, 0, Math.PI / 4, 0);
      b.box(0.8, 1.4, 0.05, cx + 0.3, 0.7, cz + hh + 0.02, '#4a3a2a');
      b.box(0.6, 0.5, 0.05, cx - hw * 0.5, 1.3, cz + hh + 0.02, '#2a2e34');
    } else if (kind === 27) {
      // Nets drying over a bamboo rack.
      for (const s2 of [-1, 1]) b.box(0.08, 1.3, 0.08, cx + s2 * hw, 0.65, cz, '#b0905a');
      b.box(hw * 2 + 0.1, 0.06, 0.06, cx, 1.3, cz, '#b0905a');
      b.box(hw * 2, 0.9, 0.04, cx, 0.86, cz, '#7a8a6a');
      for (let i = 0; i < 4; i++) b.box(0.12, 0.12, 0.12, cx - hw + 0.4 + i * (hw * 2 - 0.8) / 3, 0.45, cz + 0.04, '#e0602a');
    } else if (kind === 28) {
      // A palm on the coast, a tree up in the hills.
      const coast = this.world.level.layout === 'shore' && this.world.level.shore !== 'river';
      if (coast) {
        // A coconut palm: the curved, ringed trunk and arching fronds the coast roads use, at
        // two thirds of their size, so the crown stays under the camera looking down.
        const pb = new GeoBuilder();
        palm(pb, new Rng(seed * 17 + 3), 0, 0, (seed % 3) - 1);
        const pg = pb.build();
        b.addBuilt(pg, new THREE.Matrix4().makeTranslation(cx, 0, cz).multiply(new THREE.Matrix4().makeScale(0.62, 0.62, 0.62)));
        pg.dispose();
      } else {
        canopyTree(b, new Rng(seed * 17 + 3), ['#2f6b34', '#3f7a3a', '#35702e'], '#4a3626', cx, cz, seed % 2 ? 1 : -1, 0.62, 0.4);
      }
    } else if (kind === 29) {
      // The shrine: a plinth, the sanctum with its doorway and lamp, and the tiered spire.
      b.box(hw * 2 + 0.6, 0.6, hh * 2 + 0.6, cx, 0.3, cz, '#a89e8c');
      b.box(hw * 2, 3.0, hh * 2, cx, 2.1, cz, '#d8ccb4');
      b.box(1.2, 1.8, 0.1, cx, 1.5, cz + hh + 0.02, '#3a2a20');
      for (let i = 0; i < 4; i++) b.box(hw * (1.8 - i * 0.38), 0.7, hh * (1.8 - i * 0.38), cx, 3.95 + i * 0.7, cz, i % 2 ? '#e0d4bc' : '#d0c4aa');
      b.add(new THREE.ConeGeometry(0.4, 1.0, 8), '#d8a530', cx, 7.1, cz);
      b.box(0.05, 1.6, 0.05, cx + 0.3, 7.6, cz, '#7a6a5a');
      b.box(0.6, 0.35, 0.02, cx + 0.62, 8.2, cz, '#e86a1a');
      g.box(0.18, 0.18, 0.05, cx, 0.95, cz + hh + 0.08, '#ffb050');
    } else if (kind === 30) {
      // The banyan: a broad trunk, hanging roots and a wide canopy, with a stone platform round it.
      b.add(new THREE.CylinderGeometry(hw * 1.2, hw * 1.2, 0.5, 12), '#a89e8c', cx, 0.25, cz);
      b.add(new THREE.CylinderGeometry(0.45, 0.7, 3.6, 9), '#5a4a38', cx, 2.3, cz);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.box(0.05, 2.6, 0.05, cx + Math.cos(a) * 2.2, 2.6, cz + Math.sin(a) * 2.2, '#6a5a44');
      }
      for (const [dx, dz, r2] of [[0, 0, 3.0], [1.8, 0.8, 2.0], [-1.6, -0.6, 2.2], [0.4, -1.8, 1.8]] as Array<[number, number, number]>) leafy(b, r2, cx + dx, 4.8, cz + dz, '#3a6430', 0.55);
    } else if (kind === 31) {
      // A state transport bus, red and cream, stalled with its door open.
      stBus(b, cx, cz, hh * 2, seed);
    } else if (kind === 32) {
      // The lighthouse: a tapering white tower with red bands, the gallery and the lamp room.
      b.add(new THREE.CylinderGeometry(hw * 0.7, hw, 11, 14), '#f0ece2', cx, 5.5, cz);
      // Red bands, a hair proud of the tapering tower (at their own height on the taper).
      const rAt = (y: number): number => hw * (1 - (0.3 * y) / 11) + 0.025;
      for (const y of [2.5, 6.5]) b.add(new THREE.CylinderGeometry(rAt(y + 0.6), rAt(y - 0.6), 1.2, 14), '#b8322a', cx, y, cz);
      b.add(new THREE.CylinderGeometry(hw * 0.9, hw * 0.9, 0.15, 14), '#2a2a2e', cx, 11.1, cz);
      b.add(new THREE.CylinderGeometry(hw * 0.5, hw * 0.5, 1.2, 10), '#3a4a52', cx, 11.8, cz);
      b.add(new THREE.ConeGeometry(hw * 0.6, 0.8, 10), '#b8322a', cx, 12.8, cz);
      g.add(new THREE.CylinderGeometry(hw * 0.35, hw * 0.35, 0.7, 10), '#fff4c8', cx, 11.8, cz);
      // Glazing bars round the lamp room, a railing on the gallery, a door and two windows.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.box(0.05, 1.2, 0.05, cx + Math.cos(a) * hw * 0.5, 11.8, cz + Math.sin(a) * hw * 0.5, '#1e2226');
        b.box(0.04, 0.6, 0.04, cx + Math.cos(a) * hw * 0.88, 11.5, cz + Math.sin(a) * hw * 0.88, '#2a2a2e');
      }
      b.add(new THREE.TorusGeometry(hw * 0.88, 0.03, 4, 20), '#2a2a2e', cx, 11.8, cz, Math.PI / 2, 0, 0);
      for (const y of [4.5, 8.5]) b.box(0.4, 0.6, 0.05, cx, y, cz + hw * (1 - y * 0.027) - 0.02, '#2a3440');
      this.lampAt = [cx, 11.8, cz];
      b.box(0.9, 1.8, 0.05, cx, 0.9, cz + hw - 0.02, '#3a2a20');
    } else if (kind === 33) {
      // A weathered rock, with a smaller one leaning on it.
      const r = Math.max(hw, hh) * 1.05;
      b.rock(r, cx, r * 0.18, cz, seed % 2 ? '#6a6660' : '#5e5a54', 0.68, seed, seed);
      b.rock(r * 0.45, cx + hw * 0.9, r * 0.08, cz + hh * 0.6, seed % 2 ? '#5e5a54' : '#6a6660', 0.6, seed + 9);
    } else if (kind === 35) {
      // Water: drawn with the ground.
    } else if (kind === 36) {
      // A bell post: a stone pillar with a brass bell hung under a little cap.
      b.box(0.3, 2.2, 0.3, cx, 1.1, cz, '#b8ad98');
      b.box(0.5, 0.12, 0.5, cx, 2.26, cz, '#a89e8c');
      b.add(new THREE.CylinderGeometry(0.08, 0.2, 0.3, 10), '#c8a040', cx, 1.95, cz + 0.3);
    } else if (kind === 11) {
      // Generator: yellow casing, control panel and exhaust.
      b.box(hw * 2, 1.3, hh * 2, cx, 0.65, cz, '#d9a520');
      b.box(hw * 2 + 0.1, 0.1, hh * 2 + 0.1, cx, 1.32, cz, '#2a2a2e');
      b.box(0.6, 0.5, 0.05, cx - hw * 0.4, 0.9, cz + hh + 0.02, '#1e2026');
      b.cylinder(0.1, 0.8, cx + hw * 0.6, 1.7, cz, '#3d3f44', 6);
      this.genAt = [cx - hw * 0.4, cz + hh + 0.06];
    }
  }

  /** Where the generator's status light sits. */
  private genAt: [number, number] | null = null;

  addShake(a: number): void {
    this.shake = Math.max(this.shake, a * this.shakeScale);
  }

  hurt(): void {
    this.hurtFlash = 1;
    this.addShake(10);
  }

  popText(text: string, x: number, y: number, colour: string): void {
    const i = this.popNext;
    this.popNext = (i + 1) % POPUPS;
    const el = this.popEls[i]!;
    el.textContent = text;
    el.style.color = colour;
    el.style.fontSize = '20px';
    el.hidden = false;
    this.popLife[i] = 1;
    this.popPos[i]!.set(x - this.world.level.width / 2, 2.2, -y);
  }

  hidePopups(): void {
    for (const el of this.popEls) el.hidden = true;
    this.popLife.fill(0);
  }

  /** Raj's arms flow from one hold into the next instead of snapping: carry, guard, blow, aim. */
  private easeArms(dt: number, aiming: boolean): void {
    const f = this.rajFig;
    const parts = [f.armL, f.foreL, f.handL, f.armR, f.foreR, f.handR, this.grip];
    const swap = aiming !== this.wasAiming || this.armFrom.length === 0;
    this.wasAiming = aiming;
    const k = 1 - Math.exp(-dt * 24);
    parts.forEach((p, i) => {
      const q = (this.armFrom[i] ??= p.quaternion.clone());
      // The gun and the blade sit differently in the hand: that change is not a movement.
      if (swap && p === this.grip) q.copy(p.quaternion);
      p.quaternion.copy(q.slerp(p.quaternion, k));
    });
  }

  draw(alpha: number, dt: number, weapon: 'bat' | 'machete' | 'axe'): void {
    const fw = this.world;
    const key = `${fw.level.layout}:${fw.level.width}x${fw.level.depth}:${fw.shelves.length}:${fw.shelves[0]?.y ?? 0}:${fw.crates[0]?.x ?? 0}`;
    if (this.builtFor !== fw || key !== this.layoutKey) {
      this.layoutKey = key;
      this.build();
      this.warmNext = true;
      this.lastT = -1;
    }
    // The level has just started, or started again.
    if (fw.t < this.lastT || this.lastT < 0) {
      this.resetRide();
      this.leaveK = 0;
      this.lastPx = Number.NaN;
      if (this.lastT >= 0) {
        this.resetSheru();
        this.familyFor = null;
        this.rajYaw = Number.NaN;
      }
    }
    this.lastT = fw.t;
    this.time += dt;
    // The camp's crowd stands about on its own clock; there is no ride for it to watch here.
    crowdClock.value = this.time;
    crowdRide.value.w = 0;
    this.halos.update(this.time);
    this.shake = Math.max(0, this.shake - dt * 30);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2);
    const ox = -fw.level.width / 2;
    const px = ox + fw.prevX + (fw.x - fw.prevX) * alpha;
    const pz = -(fw.prevY + (fw.y - fw.prevY) * alpha);

    // Raj: face the way he walks, legs and arms in a walk cycle, swing the weapon.
    // His legs go by the ground he covers, not by the stick: against a wall, or stopping at the car,
    // they stop with him.
    const covered = Number.isNaN(this.lastPx) ? 0 : Math.hypot(px - this.lastPx, pz - this.lastPz);
    this.lastPx = px;
    this.lastPz = pz;
    if (dt > 0) this.rajSpeed += (Math.min(9, covered / dt) - this.rajSpeed) * Math.min(1, dt * 14);
    const pace = fw.alive ? THREE.MathUtils.clamp((this.rajSpeed - 0.12) / 3, 0, 1) : 0;
    this.stride += (pace - this.stride) * Math.min(1, dt * 12);
    this.walkPhase += Math.min(covered, 0.4) * 2.25;
    this.raj.position.set(px, 0, pz);
    // Turn quickly but not in one frame, and keep the turn rate for the bank.
    const wantYaw = Math.atan2(Math.cos(fw.facing), -Math.sin(fw.facing));
    if (!Number.isFinite(this.rajYaw)) this.rajYaw = wantYaw;
    const dYaw = Math.atan2(Math.sin(wantYaw - this.rajYaw), Math.cos(wantYaw - this.rajYaw));
    const turn = dYaw * Math.min(1, dt * 16);
    this.rajYaw += turn;
    this.rajTurn += ((dt > 0 ? turn / dt : 0) - this.rajTurn) * Math.min(1, dt * 8);
    this.raj.rotation.y = this.rajYaw;
    if (!fw.alive) this.raj.rotation.x = Math.max(this.raj.rotation.x - dt * 3, -1.4);
    else this.raj.rotation.x = 0;
    // Raj holds the pistol up for a moment after each shot; otherwise his melee weapon.
    const aiming = fw.aimK > 0 && fw.hasPistol;
    this.armMeshes.bat.visible = !aiming && weapon === 'bat';
    this.armMeshes.machete.visible = !aiming && weapon === 'machete';
    this.armMeshes.axe.visible = !aiming && weapon === 'axe';
    this.pistol.visible = aiming;
    // The flash is drawn for at least one frame however long the frame is, then fades.
    if (this.flashT > 0) {
      const k = Math.max(0.2, this.flashT / 0.07);
      this.flash.scale.setScalar(0.6 + k * 0.7);
      this.tracer.scale.x = this.tracer.scale.y = k;
      this.flashT -= dt;
    } else if (this.flash.visible) this.flash.visible = this.tracer.visible = false;
    const hurtK = Math.max(0, 1 - fw.hp / (fw.maxHp * 0.4));
    // Guard up when a zombie is close: the nearest one within 4.5 m.
    let near = 99;
    for (const z of fw.zombies) {
      if (!z.active || z.hp <= 0) continue;
      near = Math.min(near, Math.hypot(z.x - fw.x, z.y - fw.y));
    }
    const ready = fw.alive && !aiming && near < 4.5 ? 1 : 0;
    this.readyK += (ready - this.readyK) * Math.min(1, dt * (ready ? 7 : 3));
    const rk = this.readyK;
    // Walking he leans into the step a little; on guard, a touch more, over bent knees.
    this.rajFig.pose({ phase: this.walkPhase, stride: this.stride, time: this.time, slump: hurtK * (1 - rk * 0.6), lean: fw.dodgeT > 0 ? 0.35 : this.stride * 0.06 + rk * 0.1, turn: this.rajTurn });
    // Bank into turns: the body tips toward the inside, the head stays level.
    const bank = THREE.MathUtils.clamp(-this.rajTurn * 0.03, -0.16, 0.16) * (0.4 + this.stride * 0.6);
    this.rajFig.torso.rotation.z += bank;
    this.rajFig.head.rotation.z -= bank * 0.7;
    if (rk > 0.01 && fw.dodgeT <= 0) {
      this.rajFig.hips.position.y -= 0.05 * rk;
      this.rajFig.shinL.rotation.x += 0.22 * rk;
      this.rajFig.shinR.rotation.x += 0.22 * rk;
      this.rajFig.legL.rotation.x -= 0.12 * rk;
      this.rajFig.legR.rotation.x -= 0.1 * rk;
      this.rajFig.footL.rotation.x -= 0.1 * rk;
      this.rajFig.footR.rotation.x -= 0.12 * rk;
    }
    // Lean into a dodge hop, legs tucked.
    if (fw.dodgeT > 0 && fw.alive) {
      this.rajFig.legL.rotation.x = -0.6;
      this.rajFig.legR.rotation.x = 0.3;
      this.rajFig.shinL.rotation.x = 1.1;
      this.rajFig.shinR.rotation.x = 0.6;
    }
    const k = fw.swingK;
    const f = this.rajFig;
    f.handL.rotation.set(0, 0, 0);
    f.setGrip('L', 0);
    // The fingers close as far as the handle lets them.
    const thin = this.armMeshes.machete.visible ? 0.92 : this.armMeshes.axe.visible ? 0.88 : 0.84;
    f.setFingers('R', 0.82, thin, thin);
    // Raj's own right arm holds the weapon. Idle, it is carried over the shoulder, hand at the waist.
    // Swinging, the arm is raised over the shoulder and swept across with the wrist cocked, the body
    // twisting with it and the free arm pulling back.
    if (aiming) {
      // Both hands on the gun in front of the chest, level at the target, kicking up with each shot.
      // Arms nearly straight, the left hand wrapped over the right, the first finger on the trigger.
      const kick = Math.pow(fw.aimK, 6) * 0.35;
      f.armR.rotation.set(-1.2 - kick, 0, -0.3);
      f.foreR.rotation.set(-0.35, 0, 0);
      f.handR.rotation.set(0, 0, 0.3);
      this.grip.rotation.set(Math.PI / 2, 0, 0);
      f.setFingers('R', 0.7, 0.35, 0.95);
      f.armL.rotation.set(-1.08 - kick, 0, 0.54);
      f.foreL.rotation.set(-0.45, 0, 0.1);
      f.handL.rotation.set(-0.1, 0.3, -0.6);
      f.setFingers('L', 0.5, 0.8, 0.8);
      f.torso.rotation.y = 0;
    } else if (k > 0) {
      const u = 1 - k;
      this.arm.rotation.set(-0.5 + Math.sin(u * Math.PI) * 0.5, 1.4 - u * 2.8, 0);
      this.swingQ.copy(this.arm.quaternion).multiply(Foot3D.ARM_DOWN);
      f.armR.quaternion.copy(this.swingQ);
      f.foreR.rotation.set(-0.12 - Math.sin(u * Math.PI) * 0.1, 0, 0);
      // The wrist cocks with the blow; the handle lies across the palm, through the closed fingers.
      f.handR.rotation.set(0.5 + Math.sin(u * Math.PI) * 0.2, 0, 0);
      this.grip.rotation.set(0.5, 0, 0);
      // Wind up, then step into the blow: the body twists through, bends over it and the hips follow.
      const drive = Math.sin(u * Math.PI);
      f.torso.rotation.y = 0.5 - u * 1.0;
      f.torso.rotation.x += drive * 0.2 + (u < 0.25 ? -0.08 * (1 - u * 4) : 0);
      f.hips.rotation.y += (0.25 - u * 0.5) * 0.6;
      f.hips.position.y -= drive * 0.04;
      f.armL.rotation.set(-0.6 + drive * 0.3, 0, 0.5 + drive * 0.2);
      f.foreL.rotation.set(-0.9, 0, 0);
    } else {
      const sway = Math.sin(this.walkPhase) * 0.08 * this.stride + Math.sin(this.time * 2) * 0.02;
      // Carried: hand at the waist, the weapon over the shoulder. On guard: raised across the body
      // in front, the free hand up too, the blade bobbing with his breath.
      const bob = Math.sin(this.time * 3.1) * 0.03 * rk;
      f.armR.rotation.set(THREE.MathUtils.lerp(-0.1 + sway, -0.6 + bob, rk), 0.22 * rk, THREE.MathUtils.lerp(-0.1, -0.05, rk));
      f.foreR.rotation.set(THREE.MathUtils.lerp(-1.95 - sway * 0.5, -1.2, rk), 0.4 * rk, 0);
      f.handR.rotation.set(THREE.MathUtils.lerp(-0.12, 0.25, rk), 0, 0);
      this.grip.rotation.set(THREE.MathUtils.lerp(-0.1, 0.2, rk), 0, THREE.MathUtils.lerp(-0.18, -0.4, rk));
      if (rk > 0.01) {
        f.armL.rotation.set(THREE.MathUtils.lerp(f.armL.rotation.x, -0.5 - bob, rk), 0, THREE.MathUtils.lerp(f.armL.rotation.z, 0.28, rk));
        f.foreL.rotation.set(THREE.MathUtils.lerp(f.foreL.rotation.x, -1.25, rk), 0, 0);
        f.torso.rotation.y += 0.22 * rk;
        f.setGrip('L', 0.45 * rk);
      }
    }
    this.easeArms(dt, aiming);
    this.raj.visible = !(fw.invuln > 0.3 && Math.floor(this.time * 16) % 2 === 0);
    const lv = fw.leave;
    if (lv && this.ride && fw.way?.out.board && (lv.k > 0 || lv.aboard)) {
      this.armMeshes.bat.visible = this.armMeshes.machete.visible = this.armMeshes.axe.visible = this.pistol.visible = false;
      this.raj.visible = boardPose(f, this.raj, this.ride, SEATS.raj, lv.k, px, pz, this.rajYaw) && !lv.aboard;
      this.ride.setDoor(SEATS.raj, doorOpen(lv.k));
      this.rideSeats[0]!.visible = lv.k > 0.86;
      // Engine on: the headlights come up, and the springs take his weight.
      this.headMat.opacity = THREE.MathUtils.smoothstep(lv.k, 0.9, 1) * 0.36;
      this.rig!.rotation.z = Math.sin(THREE.MathUtils.smoothstep(lv.k, 0.45, 0.95) * Math.PI) * -0.012;
    }
    this.drawSheru(dt);
    this.drawFamily(dt);

    // Torch follows Raj's facing.
    const fx = Math.cos(fw.facing);
    const fz = -Math.sin(fw.facing);
    this.torch.position.set(px + fx * 0.3, 1.5, pz + fz * 0.3);
    this.torch.target.position.set(px + fx * 8, 0, pz + fz * 8);
    const hasTorch = !fw.level.time && (fw.level.layout !== 'flat' || fw.crates.some((c) => c.kind === 'torch' && !c.active));
    this.torch.intensity = hasTorch ? 50 : 0;
    this.torch.color.set('#fff1c8');
    if (hasTorch && lv && this.ride && fw.way?.out.board) {
      // He puts the torch away at the car, and the lamp in its roof comes on with the door.
      const near = 1 - THREE.MathUtils.smoothstep(lv.left(), 0.3, 2.2);
      const lamp = THREE.MathUtils.smoothstep(lv.k, 0.05, 0.25) * (1 - THREE.MathUtils.smoothstep(lv.k, 0.85, 1));
      if (near > 0.98) {
        this.ride.seatAt(SEATS.raj, this.torch.target.position);
        const wx = fw.way.out.x + ox;
        const wz = -fw.way.out.y;
        this.torch.position.set(THREE.MathUtils.lerp(this.torch.target.position.x, wx, 1.5), 3.4, THREE.MathUtils.lerp(this.torch.target.position.z, wz, 1.5));
        this.torch.target.position.set(wx, 0.4, wz);
        this.torch.color.set('#ffcf90');
        this.torch.intensity = 26 * lamp;
      } else this.torch.intensity = 50 * (1 - near);
    }
    // Only switched with the torch itself (a change recompiles the lit materials once).
    const torchShadow = hasTorch && this.gl.shadowMap.enabled;
    if (this.torch.castShadow !== torchShadow) this.torch.castShadow = torchShadow;
    for (let i = 0; i < this.tubes.length; i++) {
      const l = this.tubes[i]!;
      const base = l.userData.base as number;
      const lay = this.world.level.layout;
      const fire = (lay === 'gates' && i !== 2) || (lay === 'camp' && i < 3);
      l.intensity = fire ? base * (0.85 + Math.sin(this.time * 7 + i) * 0.08 + Math.sin(this.time * 13 + i * 2) * 0.05)
        : i === 1 ? base * dyingTube(this.time) : base;
    }

    // Police lights sweep through the flat's windows.
    if (fw.level.layout === 'flat' && this.tubes.length > 4) {
      const red = Math.sin(this.time * 7) > 0;
      this.tubes[4]!.intensity = red ? 10 : 0;
      this.tubes[5]!.intensity = red ? 0 : 10;
    }
    // Zombies: each type walks its own way, rears back to lunge, snaps back when hit, falls and fades.
    if (!this.zBlobs.mesh.parent) this.scene.add(this.zBlobs.mesh);
    this.zBlobs.begin();
    const shadowMap = this.gl.shadowMap.enabled;
    fw.zombies.forEach((z, i) => {
      let zm = this.zombieMeshes[i];
      if (!zm) return;
      if (zm.type !== z.type || zm.variant !== z.variant) {
        // A wave reused this slot for a different type.
        this.scene.remove(zm.fig.root);
        zm.fig.dispose();
        zm = this.zombieMeshes[i] = this.makeZombie(z.type, z.variant);
      }
      const m = zm.fig.root;
      m.visible = z.active;
      if (!z.active || z.down === 0) {
        // Back on its feet (a reused slot): hand the joints back to the walk cycle.
        if (zm.rag) {
          this.ragdolls.remove(zm.rag);
          zm.rag = null;
          zm.fig.resetJoints();
        }
      }
      if (!z.active) {
        zm.puffed = false;
        zm.lx = NaN;
        return;
      }
      const sy = m.scale.y;
      const def = ZOMBIES[z.type];
      // The walk cycle used to run on the clock at full stride whatever the zombie did, so one
      // standing still (winding up, staggered, waiting its turn round Raj) bobbed and marched on
      // the spot, and one shoved back slid on still feet. The cycle now follows the distance it
      // covers, and the stride eases with its speed.
      const target = Math.atan2(Math.cos(z.facing), -Math.sin(z.facing));
      if (Number.isNaN(zm.lx)) {
        zm.lx = z.x;
        zm.ly = z.y;
        zm.face = target;
      }
      const moved = Math.hypot(z.x - zm.lx, z.y - zm.ly);
      zm.lx = z.x;
      zm.ly = z.y;
      const speed = dt > 0 ? moved / dt : 0;
      zm.move += (Math.min(1, speed / def.speed) - zm.move) * Math.min(1, dt * 8);
      zm.phase += Math.min(moved, def.speed * 0.1) * ((2.2 + def.speed * 2.2) / def.speed);
      // Turn towards where it's heading at a body's pace instead of snapping round in one frame.
      const turn = (z.type === 'runner' ? 9 : z.type === 'brute' ? 3.5 : 5) * dt;
      let dA = target - zm.face;
      dA = Math.atan2(Math.sin(dA), Math.cos(dA));
      const dFace = Math.max(-turn, Math.min(turn, dA));
      zm.face += dFace;
      zm.turn += ((dt > 0 ? dFace / dt : 0) - zm.turn) * Math.min(1, dt * 6);
      const face = zm.face;
      // Keen once it has noticed him: a snap on first sight, a stare while it hunts.
      const keen = (z.alert ?? 0) > 0 ? 1 : z.hunt > 0 ? 0.35 : 0;
      zm.alert += (keen - zm.alert) * Math.min(1, dt * (keen > zm.alert ? 14 : 2));
      const ph = zm.phase;
      if (z.down > 0) {
        // Physics ragdoll: flung away from Raj by the blow, it folds and lands where it lands,
        // lies still, then sinks away.
        if (!zm.rag) {
          m.position.set(ox + z.x, 0, -z.y);
          m.rotation.set(0, face, 0);
          const rag = new Ragdoll(zm.fig, (x, zz) => [
            Math.max(ox + 0.15, Math.min(ox + fw.level.width - 0.15, x)),
            Math.max(-fw.level.depth + 0.15, Math.min(-0.15, zz)),
          ]);
          const heavy = z.type === 'brute' ? 0.6 : z.type === 'runner' ? 1.15 : 1;
          const dmg = weapon === 'axe' ? 1.25 : weapon === 'machete' ? 1.1 : 1;
          rag.start(z.x - fw.x, -(z.y - fw.y), 3.4 * heavy * dmg, i * 1.31 + z.variant);
          zm.rag = rag;
          this.ragdolls.add(rag);
        }
        zm.rag.update(dt, Math.hypot(z.x - fw.x, z.y - fw.y) > 12);
        const sink = Math.max(0, z.down - 1.5) * 0.8;
        m.position.y = -sink;
        // Under the body as it lies: wide and long, fading as it sinks away.
        zm.rag.hipCentre(this.tmp);
        const lift = Math.max(0, this.tmp.y + sink - 0.25);
        this.zBlobs.add(this.tmp.x, 0.03, this.tmp.z, 0.95, 1.5, blobStrength(shadowMap, lift) * Math.max(0, 1 - sink * 2), face);
        if (z.down > 1.5 && !zm.puffed) {
          zm.puffed = true;
          zm.rag.hipCentre(this.tmp);
          for (let k = 0; k < 8; k++) this.spawnBit(this.tmp.x, 0.3, this.tmp.z, '#7a7266', 0.6);
        }
        return;
      }
      m.position.set(ox + z.x, 0, -z.y);
      // Its head goes to Raj when it hunts him; wandering, it looks where it goes.
      let look = Number.NaN;
      if (zm.alert > 0.05) {
        // Screen yaw to Raj, the same way `face` is measured.
        const toRaj = Math.atan2(fw.x - z.x, -(fw.y - z.y));
        look = Math.atan2(Math.sin(toRaj - face), Math.cos(toRaj - face));
      }
      zombiePose(zm.fig, z.type, ph, this.time, { lunge: z.lunge, stagger: z.stagger, windup: def.windup, move: zm.move, alert: zm.alert, look, turn: zm.turn });
      // Brutes stomp; the camera feels it when one is close.
      if (z.type === 'brute' && Math.abs(Math.sin(ph)) < 0.06 && Math.hypot(z.x - fw.x, z.y - fw.y) < 7) this.addShake(2.5);
      m.rotation.set(0, face, 0);
      m.scale.y = sy;
      const wide = m.scale.x * (z.type === 'brute' ? 1.25 : 1);
      this.zBlobs.add(m.position.x, 0.03, m.position.z, 0.95 * wide, 0.8 * wide, blobStrength(shadowMap), face);
    });
    this.zBlobs.end();
    this.updateBits(dt);

    // Crates: lid lifts while searching, progress bar above.
    fw.crates.forEach((c, i) => {
      const m = this.crateMeshes[i];
      if (!m) return;
      m.g.position.set(ox + c.x, 0, -c.y);
      m.lid.position.y = c.active ? 0.58 + c.search * 0.18 : 0.75;
      m.lid.rotation.z = c.active ? c.search * 0.4 : 0.9;
      m.bar.visible = c.active && c.search > 0.02;
      m.bar.scale.x = Math.max(0.01, c.search);
      m.bar.quaternion.copy(this.camera.quaternion);
      (m.g.children[3] as THREE.Mesh).visible = c.active;
    });

    // The way out: a soft light on the ground once the supplies are found, and the SUV's hazards.
    const open = fw.exitOpen && !fw.escaped;
    const calls = this.ride !== null && fw.way?.out.board === true && !fw.way.door;
    if (calls) this.exit.position.set(fw.way!.out.x - fw.level.width / 2, 0.04, -fw.way!.out.y);
    else this.exit.position.set(0, 0.04, fw.level.exitBack ? -(fw.level.depth - 0.9) : -0.9);
    this.hazards.visible = calls && open;
    this.hazardMat.opacity = Math.pow(Math.max(0, Math.sin(this.time * 5.2)), 0.6);
    const gates = fw.level.layout === 'gates';
    this.genLamp.visible = gates && this.genAt !== null;
    if (this.genAt) this.genLamp.position.set(this.genAt[0], 0.9, this.genAt[1]);
    (this.genLamp.material as THREE.MeshBasicMaterial).color.set(fw.exitOpen ? '#3fd07a' : Math.sin(this.time * 6) > 0 ? '#ff3a2a' : '#5a1410');
    // Power back on: the floodlights on the gate towers light the yard.
    this.flood.visible = gates && fw.exitOpen;
    this.flood.position.set(0, 7, -2);
    this.flood.target.position.set(px * 0.5, 0, pz);
    const em = this.exit.material as THREE.MeshBasicMaterial;
    em.opacity += ((open ? 0.42 + Math.sin(this.time * 1.8) * 0.06 : 0) - em.opacity) * Math.min(1, dt * 3);
    this.exit.visible = em.opacity > 0.01;

    // Camera: high and behind, looking forward into the store; or over Raj's shoulder.
    const c = this.camera;
    const portrait = c.aspect < 1;
    const lid = this.footView === 'third';
    if (this.ceiling) this.ceiling.visible = lid;
    if (this.ceilGlow) this.ceilGlow.visible = lid;
    for (const f of this.fans) {
      f.visible = lid;
      f.rotation.y += dt * 2.4;
    }
    if (this.shafts) {
      const sh = this.shafts;
      sh.mesh.visible = this.shaftsOn;
      sh.uniforms.uTime.value = this.time;
      // From above the beams are seen side-on through the open roof: keep them fainter there.
      sh.uniforms.uStrength.value = lid ? 1 : 0.6;
      for (let i = 0; i < this.tubes.length; i++) {
        const l = this.tubes[i]!;
        const base = l.userData.base as number;
        sh.level(i, base > 0 ? l.intensity / base : l.intensity / 10);
      }
    }
    if (this.footView === 'third') this.placeShoulder(dt, px, pz, portrait);
    else {
      // Leaving, the camera comes down a little to watch them go.
      this.leaveK += ((fw.leave ? 1 : 0) - this.leaveK) * Math.min(1, dt * 1.6);
      const dist = (portrait ? 19 : 15) * (1 - 0.32 * this.leaveK);
      c.fov = portrait ? 50 : 40;
      c.near = 0.3;
      c.updateProjectionMatrix();
      const lookZ = pz - (portrait ? 3.2 : 2.2);
      c.position.set(px * 0.85 + 2.2, dist * 0.82, lookZ + dist * 0.62);
      if (this.shake > 0) {
        c.position.x += (Math.random() - 0.5) * this.shake * 0.02;
        c.position.y += (Math.random() - 0.5) * this.shake * 0.02;
      }
      c.lookAt(px * 0.85, 0, lookZ);
    }
    followShadow(this.moon, this.moonAim.set(px, 0, pz), MOON_OFFSET);
    const day = fw.level.time ? DAY_LIGHT[fw.level.time] : null;
    this.scene.background = (this.scene.background as THREE.Color).set(this.hurtFlash > 0 ? '#2a0f12' : this.air);
    (this.scene.fog as THREE.Fog).color.copy(this.air);
    if (this.sky?.mesh.visible) this.sky.update(c, this.time);
    this.fires.update(this.time);
    if (this.water) this.waterMat.sync(this.time, this.scene.background as THREE.Color, this.moon, this.hemi);
    heroWindow.value.set(px, 1, pz);
    this.falls?.update(this.time);
    this.butterflies?.update(this.time, null);
    if (this.beam.visible) this.beam.rotation.y = this.time * 0.6;

    // A darker exposure than the street views; put the street's back afterwards.
    const exposure = this.gl.toneMappingExposure;
    this.gl.toneMappingExposure = day ? day.exposure : 1.0;
    if (this.warmNext) {
      this.warmNext = false;
      warmScene(this.gl, this.scene, c);
    }
    clearBend();
    present(this.gl, this.scene, c);
    this.gl.toneMappingExposure = exposure;
    this.updatePopups(dt);
  }

  /** Turns the third-person camera round Raj by hand (drag, mouse, right stick, Q and E). */
  turnCamera(dYaw: number): void {
    this.shoulder.yaw += dYaw;
    this.camHeld = 0;
  }

  /**
   * Turns a stick or key push (right, up) into a walk in the level: as it is in the top view, or
   * relative to where the camera looks in third person.
   */
  moveFor(ix: number, iy: number, out: { x: number; y: number }): void {
    if (this.footView !== 'third') {
      out.x = ix;
      out.y = iy;
      return;
    }
    const w = this.moveTmp;
    this.shoulder.toWorld(ix, iy, w);
    // Scene z runs the other way from the level's y.
    out.x = w.x;
    out.y = -w.z;
  }

  private readonly moveTmp = { x: 0, z: 0 };

  /** Which way the on-screen compass points (degrees clockwise from up) for a level offset (dx, dy). */
  compassDeg(dx: number, dy: number): number {
    if (this.footView !== 'third') return 90 - (Math.atan2(dy, dx) * 180) / Math.PI;
    const y = this.shoulder.yaw;
    // Scene z runs the other way from the level's y. Forward (-sin, -cos), right (cos, -sin).
    const fwd = dx * -Math.sin(y) + -dy * -Math.cos(y);
    const rgt = dx * Math.cos(y) + -dy * -Math.sin(y);
    return (Math.atan2(rgt, fwd) * 180) / Math.PI;
  }

  /** Starts the shoulder camera behind Raj, the way he faces. */
  resetShoulder(): void {
    const f = this.world.facing;
    this.shoulder.yaw = Math.atan2(-Math.cos(f), Math.sin(f));
    this.shoulder.dist = ShoulderCam.FULL;
    this.camHeld = 9;
  }

  /**
   * The over-the-shoulder camera. When Raj walks and the player isn't turning the camera, it
   * swings round behind him; it slides in rather than pass through a wall or a tall shelf.
   */
  private placeShoulder(dt: number, px: number, pz: number, portrait: boolean): void {
    const fw = this.world;
    const c = this.camera;
    this.camHeld += dt;
    if (fw.moving && fw.alive && this.camHeld > 1.2) {
      const want = Math.atan2(-Math.cos(fw.facing), Math.sin(fw.facing));
      let d = want - this.shoulder.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      // Only swing round when he isn't walking towards the camera (that would spin the view).
      if (Math.abs(d) < 2.4) this.shoulder.yaw += d * Math.min(1, dt * 1.6);
    }
    const W = fw.level.width;
    this.shoulder.update(dt, px, pz, (x, z) => this.camBlocked(x, z));
    c.fov = portrait ? 72 : 60;
    c.near = 0.1;
    c.updateProjectionMatrix();
    c.position.copy(this.shoulder.pos);
    if (this.shake > 0) {
      c.position.x += (Math.random() - 0.5) * this.shake * 0.012;
      c.position.y += (Math.random() - 0.5) * this.shake * 0.012;
    }
    const look = this.shoulder.look;
    if (!fw.leave) this.sideAt = undefined;
    else if (this.sideAt === undefined) {
      this.sideAt = this.sideView();
      // With the car in between, a cut rather than a ride through it.
      const car = fw.way?.car;
      if (this.sideAt && car && crossesBox([c.position.x + W / 2, -c.position.z], [this.sideAt.x + W / 2, -this.sideAt.z], car, 0.3)) this.sideK = 1;
    }
    this.sideK = this.sideAt ? Math.min(1, this.sideK + dt / 1.1) : 0;
    if (this.sideAt && this.sideK > 0) {
      const k = THREE.MathUtils.smootherstep(this.sideK, 0, 1);
      const car = fw.way!.car!;
      const at = this.sideLook.set((px * 2 + car.x - W / 2) / 3, 1.05, (pz * 2 - car.y) / 3);
      c.position.lerp(this.sideAt, k);
      look.lerp(at, k);
    }
    c.lookAt(look);
  }

  /** Where the camera stands while they get in (undefined until they leave, null without a car). */
  private sideAt: THREE.Vector3 | null | undefined = undefined;
  private sideK = 0;
  private readonly sideLook = new THREE.Vector3();

  /** Is a scene point inside a wall, a tall shelf or the SUV, where the camera must not go? */
  private camBlocked(x: number, z: number): boolean {
    const fw = this.world;
    const W = fw.level.width;
    const D = fw.level.depth;
    const lx = x + W / 2;
    const ly = -z;
    const a = this.annex;
    if (a) {
      // Indoors the walls are walls: it stays in the room, in the bay the family came in by, in the
      // doorway or in the place beyond it.
      const m = 0.22;
      const inside = lx > m && lx < W - m && ly < D - m && ly > (this.entry > 0 ? m - this.entry : m);
      const beyond = x > a.x0 + m && x < a.x1 - m && z > a.z0 + m && z < a.z1 - m;
      const door = x > a.door[0] + 0.12 && x < a.door[1] - 0.12 && (fw.level.exitBack ? ly > D - 1 && ly < D + 1 : ly > -1 && ly < 1);
      if (!inside && !beyond && !door) return true;
    } else if (lx < -3 || lx > W + 3 || ly < -3 || ly > D + 3) {
      // In the open it may stand a few metres out, as it does in the top view.
      return true;
    }
    const car = this.ride?.box;
    if (car && Math.abs(lx - car.x) < car.hw + 0.25 && Math.abs(ly - car.y) < car.hd + 0.25) return true;
    for (const sh of fw.shelves) {
      if (!TALL_KINDS.has(sh.kind)) continue;
      if (Math.abs(lx - sh.x) < sh.hw + 0.2 && Math.abs(ly - sh.y) < sh.hh + 0.2) return true;
    }
    return false;
  }

  /**
   * Getting into the SUV, the camera leaves Raj's shoulder for a spot off the car's side with a
   * clear view of his door: squeezed between a wall and the car it would see neither.
   */
  private sideView(): THREE.Vector3 | null {
    const fw = this.world;
    const out = fw.way?.out;
    const car = fw.way?.car;
    if (!out || !car) return null;
    const x = out.x - fw.level.width / 2;
    const z = -out.y;
    // Away from the car's side at the door.
    const away = Math.atan2(z + car.y, x - (car.x - fw.level.width / 2));
    const side = Math.abs(Math.cos(away)) * car.hd > Math.abs(Math.sin(away)) * car.hw ? (Math.cos(away) > 0 ? 0 : Math.PI) : Math.sin(away) > 0 ? Math.PI / 2 : -Math.PI / 2;
    let best: THREE.Vector3 | null = null;
    let score = -Infinity;
    for (let i = -7; i <= 7; i++) {
      const a = side + i * 0.17;
      let d = 0.4;
      while (d < 4.6 && !this.camBlocked(x + Math.cos(a) * (d + 0.2), z + Math.sin(a) * (d + 0.2))) d += 0.2;
      // A three-quarter view beats square on, and the nearer to where the camera is, the less it swings.
      const px = x + Math.cos(a) * d;
      const pz = z + Math.sin(a) * d;
      const s = Math.min(d, 4.2) * 1.4 - Math.abs(Math.abs(i * 0.17) - 0.65) * 2 - Math.hypot(px - this.camera.position.x, pz - this.camera.position.z) * 0.12;
      if (d > 1.8 && s > score) {
        score = s;
        best = new THREE.Vector3(px, 1.75, pz);
      }
    }
    return best;
  }

  /** Dresses Raj, Tanvi and Lara for how far the story has come: 0 at home, 1 at the gates. */
  setWear(wear: number): void {
    const w = Math.round(wear * 4) / 4;
    if (w === this.wear) return;
    this.wear = w;
    const old = this.rajFig;
    old.handR.remove(this.grip);
    this.raj.remove(old.root);
    old.dispose();
    this.rajFig = new Figure(armed(wornLook(LOOKS.raj, w)), this.mat, this.glowMat);
    this.raj.add(this.rajFig.root);
    this.rajFig.handR.add(this.grip);
    this.grip.position.copy(this.rajFig.holdR);
    this.rajFig.setGrip('R', 1);
    const looks = [LOOKS.tanvi, LOOKS.lara];
    this.followers.forEach((f, i) => {
      this.scene.remove(f.fig.root);
      f.fig.dispose();
      f.fig = new Figure(wornLook(looks[i]!, w), this.mat, this.glowMat);
      f.fig.root.visible = false;
      this.scene.add(f.fig.root);
    });
  }

  /**
   * In the building Tanvi and Lara move like a family, not two people on a string: they walk
   * Raj's path round the furniture, Lara holding her mother's hand; Lara hides behind Tanvi when
   * a zombie comes near and Tanvi stands in front of her; standing about they look round. And they
   * help: Tanvi points out supplies and shoves a zombie off Raj; Lara warns him of one behind him.
   * The thinking is in systems/family.ts; this draws it and turns its calls into lines and shoves.
   */
  private drawFamily(dt: number): void {
    const fw = this.world;
    const on = fw.level.layout === 'stairwell' || fw.level.layout === 'apartment';
    if (!on) {
      for (const f of this.followers) f.fig.root.visible = false;
      this.familyFor = null;
      return;
    }
    if (this.familyFor !== fw.level) {
      // A new level: they start just behind Raj on free floor, never inside him.
      this.familyFor = fw.level;
      this.family.reset(this.dogWorld, fw);
    }
    const out = [this.leaveWalk('tanvi', this.family.tanvi.brain, dt), this.leaveWalk('lara', this.family.lara.brain, dt)];
    if (!out[0] || !out[1]) {
      // Whoever has already set off for the car goes on by themselves; the other still follows.
      const keep = out.map((w) => (w ? { x: w.x, y: w.y, h: w.heading, s: w.speed } : null));
      this.family.update(dt, this.dogWorld, this.leftAt ? { ...this.leftAt, facing: fw.facing, moving: true } : fw, fw.zombies, fw.crates, this.dogSeen);
      [this.family.tanvi, this.family.lara].forEach((m, i) => {
        const q = keep[i];
        if (!q) return;
        m.brain.x = q.x;
        m.brain.y = q.y;
        m.brain.heading = q.h;
        m.brain.speed = q.s;
      });
    } else {
      this.family.calls.length = 0;
      this.family.holding = false;
      for (const m of [this.family.tanvi, this.family.lara]) {
        m.mood = m.brain.speed > 0.1 ? 'walk' : 'idle';
        m.look = Number.NaN;
      }
    }
    for (const c of this.family.calls) {
      if (c.kind === 'loot') this.popText('Raj, there!', c.x, c.y, '#ffd27a');
      else if (c.kind === 'behind') this.popText('Papa, behind you!', fw.x, fw.y, '#ffb0b0');
      else {
        fw.interfere(c.index, this.family.tanvi.x, this.family.tanvi.y, 1.0, 1.6);
        this.popText('Get away from him!', c.x, c.y, '#ffd27a');
        this.addShake(4);
      }
      this.onFamilyCall?.(c.who, c.kind);
    }
    const ox = -fw.level.width / 2;
    const members = [this.family.tanvi, this.family.lara];
    this.followers.forEach((f, i) => {
      const m = members[i]!;
      const moving = m.brain.speed > 0.3;
      // Face the way they walk; standing, turn the body part of the way to where they look.
      const want = Number.isNaN(m.look) ? m.brain.heading : m.look;
      let dA = want - f.face;
      dA = Math.atan2(Math.sin(dA), Math.cos(dA));
      const turn = dA * Math.min(1, dt * (moving ? 10 : 5));
      f.face += turn;
      f.turn += ((dt > 0 ? turn / dt : 0) - f.turn) * Math.min(1, dt * 8);
      f.x = m.x;
      f.y = m.y;
      const stride = Math.min(1, m.brain.speed / 3.2);
      f.stride += (stride - f.stride) * Math.min(1, dt * 8);
      // Catching up they break into a run. Lara is a child: quicker, shorter steps.
      f.run += (THREE.MathUtils.clamp((m.brain.speed - 3.4) / 1.6, 0, 1) - f.run) * Math.min(1, dt * 5);
      const cadence = i === 1 ? 1.22 : 1;
      f.phase += dt * 9 * cadence * (0.3 + f.stride * 0.7) * (0.6 + 0.4 * stride + 0.25 * f.run);
      const fig = f.fig;
      fig.root.visible = true;
      fig.root.position.set(ox + f.x, 0, -f.y);
      fig.root.rotation.y = Math.atan2(Math.cos(f.face), -Math.sin(f.face));
      const scared = m.mood === 'hide' ? 0.3 : m.mood === 'guard' ? 0.14 : 0.06;
      // Waiting about, they fidget (looking back, rubbing a neck); not while hiding or fighting.
      const calm = m.mood === 'hide' || m.mood === 'shove' || m.mood === 'guard' ? 0 : 0.85 * (1 - Math.max(f.arms.clasp, f.arms.hold));
      fig.pose({ phase: f.phase, stride: f.stride, time: this.time + i * 1.7, lean: scared + (m.mood === 'shove' ? 0.25 : 0), run: f.run, turn: Number.isNaN(m.look) ? f.turn : 0, fidget: calm });
      // Bank into turns while walking, head level.
      const bank = THREE.MathUtils.clamp(-f.turn * 0.025, -0.12, 0.12) * f.stride;
      fig.torso.rotation.z += bank;
      fig.head.rotation.z -= bank * 0.7;
      // The head turns the rest of the way to where they look.
      if (!Number.isNaN(m.look)) {
        let h = m.look - f.face;
        h = Math.atan2(Math.sin(h), Math.cos(h));
        fig.head.rotation.y += Math.max(-1.1, Math.min(1.1, h));
      }
      this.familyArms(m, i === 0, f, dt);
      const w = out[i];
      if (w && this.ride && w.k > 0) {
        const seat: Seat = i ? SEATS.lara : SEATS.tanvi;
        fig.root.visible = boardPose(fig, fig.root, this.ride, seat, w.k, fig.root.position.x, fig.root.position.z, fig.root.rotation.y, i ? 0.66 : 0.95) && !w.aboard;
      }
    });
    this.holdHands();
  }

  /**
   * Arms on top of the walk: hand in hand, an arm out in front of Lara, hiding, pointing, shoving,
   * hands clasped while they wait. Each eases in and out, and the hands are placed rather than the
   * joints turned, so an arm never swings through a body or a hand through a hand.
   */
  private familyArms(m: Member, tanvi: boolean, f: Follower, dt: number): void {
    const { fig, arms } = f;
    const [mother, child] = this.followers as [Follower, Follower];
    const ease = (from: number, on: boolean, rate: number): number => from + ((on ? 1 : 0) - from) * Math.min(1, dt * rate);
    arms.shove = ease(arms.shove, m.mood === 'shove', 16);
    arms.point = ease(arms.point, m.mood === 'point', 9);
    arms.guard = ease(arms.guard, m.mood === 'guard', 7);
    arms.hide = ease(arms.hide, m.mood === 'hide', 7);
    // Both faces must be turned roughly the same way, or an arm would have to reach round a back.
    const facing = Math.cos(mother.face - child.face) > 0.2;
    arms.hold = ease(arms.hold, this.family.holding && facing && (m.mood === 'walk' || m.mood === 'idle'), 6);
    arms.clasp = ease(arms.clasp, m.mood === 'idle' && f.stride < 0.15 && !this.family.holding, 3);
    const K = (k: number): number => (k < 0.01 ? 0 : THREE.MathUtils.smoothstep(k, 0, 1));

    // Which side the other one is on: 1 at this one's left (+x), -1 at the right.
    const other = tanvi ? child : mother;
    const side = Math.sign(Math.cos(f.face) * (other.y - f.y) - Math.sin(f.face) * (other.x - f.x)) || 1;
    const near = side > 0 ? 'R' : 'L';
    const far = side > 0 ? 'L' : 'R';
    fig.stance('clasp', K(arms.clasp));
    if (arms.hide > 0.01) for (const s of [-1, 1]) fig.hand(s < 0 ? 'L' : 'R', huddleHand(s, fig.trunk), K(arms.hide), [0.4, 0.6, 0.65]);
    if (arms.guard > 0.01) {
      fig.hand(near, shieldHand(side), K(arms.guard), [0.2, 0.15, 0.2]);
      fig.hand(far, guardHand(-side), K(arms.guard) * 0.8, [0.2, 0.1, 0.15]);
    }
    if (arms.point > 0.01) {
      const a = Math.atan2(Math.sin(m.pointAt - f.face), Math.cos(m.pointAt - f.face));
      if (m.mood === 'point') arms.pointA = THREE.MathUtils.clamp(a, -1.5, 1.5);
      fig.hand(arms.pointA < 0 ? 'L' : 'R', pointHand(arms.pointA), K(arms.point), [0.5, 0, 0.85]);
    }
    if (arms.shove > 0.01) for (const s of [-1, 1]) fig.hand(s < 0 ? 'L' : 'R', shoveHand(s), K(arms.shove), [0.1, 0.05, 0.05]);
  }

  /** Mother and daughter hand in hand: where their hands meet, between the two, with a small swing. */
  private holdHands(): void {
    const [t, l] = this.followers as [Follower, Follower];
    const k = Math.min(t.arms.hold, l.arms.hold);
    if (k < 0.01 || !t.fig.root.visible || !l.fig.root.visible) return;
    const K = THREE.MathUtils.smoothstep(k, 0, 1);
    const dx = l.fig.root.position.x - t.fig.root.position.x;
    const dz = l.fig.root.position.z - t.fig.root.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const across = new THREE.Vector3(dx / d, 0, dz / d);
    const ahead = new THREE.Vector3(Math.cos(t.face), 0, -Math.sin(t.face));
    const swing = Math.sin(t.phase) * 0.05 * t.stride;
    // Nearer the mother than the child: her arm hangs, the child's reaches.
    const at = new THREE.Vector3(t.fig.root.position.x, 0.775, t.fig.root.position.z).addScaledVector(across, Math.min(0.3, d * 0.55)).addScaledVector(ahead, 0.05 + swing);
    const ofT = Math.sign(-Math.sin(t.face) * (l.x - t.x) + Math.cos(t.face) * (l.y - t.y)) || 1;
    const ofL = Math.sign(-Math.sin(l.face) * (t.x - l.x) + Math.cos(l.face) * (t.y - l.y)) || 1;
    const down = new THREE.Vector3(0, -1, 0);
    t.fig.handOn(ofT > 0 ? 'R' : 'L', {
      at: at.clone().addScaledVector(across, -0.006),
      fingers: down.clone().addScaledVector(across, 0.35).addScaledVector(ahead, 0.1),
      palm: across.clone().multiplyScalar(0.8).addScaledVector(ahead, -0.6),
      pole: across.clone().multiplyScalar(0.35).addScaledVector(ahead, -1),
    }, K, [0.45, 0.55, 0.6]);
    l.fig.handOn(ofL > 0 ? 'R' : 'L', {
      at: at.clone().addScaledVector(across, 0.006).add(new THREE.Vector3(0, -0.004, 0)),
      fingers: across.clone().multiplyScalar(-1).add(new THREE.Vector3(0, 0.55, 0)).addScaledVector(ahead, 0.25),
      palm: across.clone().multiplyScalar(-0.5).addScaledVector(ahead, 0.9),
      pole: across.clone().multiplyScalar(0.4).add(new THREE.Vector3(0, -1, 0)).addScaledVector(ahead, -0.4),
    }, K, [0.5, 0.65, 0.7]);
  }

  /** A fresh Sheru for a level, and what there is in it for his nose. */
  private resetSheru(): void {
    const fw = this.world;
    this.mind.reset(this.dogWorld, fw, 1 + ((fw.level.width * 31 + fw.level.depth * 7 + fw.shelves.length * 13) | 0));
    this.smells = fw.crates.map((c) => ({ x: c.x, y: c.y, kind: 'crate', active: c.active }));
    // Pillars, posts, trees and the corners of parked cars. Not in the temple yard.
    if (fw.level.layout !== 'temple') {
      for (const sh of fw.shelves) {
        if (sh.kind === 24) continue;
        const small = sh.hw < 0.42 && sh.hh < 0.42;
        this.smells.push({ x: sh.x + (small ? 0 : sh.hw - 0.25), y: sh.y + (small ? 0 : sh.hh - 0.25), kind: 'post', active: true });
      }
    }
  }

  /**
   * When a zombie lunges at Raj near him, Sheru grabs its leg and holds it back for a moment (then
   * needs a rest).
   */
  private sheruBite(dt: number): void {
    const fw = this.world;
    const d = this.dog;
    this.biteCd = Math.max(0, this.biteCd - dt);
    this.biting = Math.max(0, this.biting - dt);
    if (this.biteCd > 0) return;
    fw.zombies.forEach((z, i) => {
      if (this.biteCd > 0 || !z.active || z.down > 0 || z.lunge <= 0) return;
      if (Math.hypot(z.x - d.x, z.y - d.y) > 1.7 || Math.hypot(z.x - fw.x, z.y - fw.y) > 2.4) return;
      fw.interfere(i, d.x, d.y, 1.8, 0.25);
      this.biteCd = 14;
      this.biting = 1.2;
      d.heading = Math.atan2(z.y - d.y, z.x - d.x);
      this.popText('Sheru!', z.x, z.y, '#ffd27a');
      this.onBark?.('bark');
    });
  }

  /** Something loud next to them: Sheru flinches. */
  startleSheru(): void {
    if (this.sheru.root.visible && !this.world.escaped) this.mind.startle();
  }

  /** Sheru where his mind has taken him, in the mood it is in. */
  private drawSheru(dt: number): void {
    const fw = this.world;
    // Sheru only joins the family on the road out of Mumbai.
    const home = fw.level.layout === 'flat' || fw.level.layout === 'stairwell' || fw.level.layout === 'apartment';
    this.sheru.root.visible = !home;
    if (home) return;
    const ox = -fw.level.width / 2;
    const m = this.mind;
    const lw = this.leaveWalk('sheru', this.dog, dt);
    if (!fw.escaped) this.sheruBite(dt);
    else this.biting = 0;
    if (lw) {
      m.state = 'heel';
      m.look = Number.NaN;
      m.bark = 0;
      m.wag = 1.1;
    } else if (this.biting > 0) this.dog.speed = 0;
    else {
      fw.crates.forEach((c, i) => {
        const s = this.smells[i];
        if (s) s.active = c.active;
      });
      this.dogNear.length = 0;
      if (!fw.escaped) {
        for (const z of fw.zombies) if (z.active) this.dogNear.push({ x: z.x, y: z.y, active: true, down: z.down, lunge: z.lunge, seen: !!z.seen, fast: z.type === 'runner' });
      }
      const raj = this.leftAt ? { ...this.leftAt, facing: fw.facing, moving: true } : fw;
      m.update(dt, this.dogWorld, raj, this.dogNear, this.smells, this.dogSeen);
      for (const c of m.calls) {
        if (c.kind === 'find') this.popText('Woof!', c.x, c.y, '#ffd27a');
        this.onBark?.(c.kind === 'growl' ? 'growl' : 'bark');
      }
    }
    const moved = this.dog.speed;
    const ease = (from: number, to: number, rate: number): number => from + (to - from) * Math.min(1, dt * rate);
    const M = this.mood;
    const at = Math.hypot(m.x - this.dogLast.x, m.y - this.dogLast.y);
    this.dogLast.x = m.x;
    this.dogLast.y = m.y;
    this.dogStride = ease(this.dogStride, Math.min(1, moved / 1.1), 9);
    M.run = ease(M.run, THREE.MathUtils.clamp((moved - 3.9) / 1.4, 0, 1), 6);
    // Paws keep to the ground: a stride covers more of it the faster he goes.
    const cover = THREE.MathUtils.lerp(DOG_STRIDE.walk + moved * 0.22, DOG_STRIDE.run + moved * 0.18, M.run);
    this.dogPhase += (Math.min(at, 0.6) / cover) * Math.PI * 2;
    const calm = this.biting <= 0 && moved < 0.2;
    const errand = m.state === 'sniff' || m.state === 'find';
    M.sit = ease(M.sit, calm && m.state === 'sit' ? 1 : 0, 4);
    M.lie = ease(M.lie, calm && m.state === 'lie' ? 1 : 0, 2.6);
    M.sniff = ease(M.sniff, errand && (moved < 1.5 || m.state === 'sniff') && Number.isNaN(m.look) ? 1 : m.state === 'heel' && moved > 0.5 && moved < 2.6 && Math.sin(this.time * 0.5) > 0.6 ? 0.8 : 0, 4);
    M.alert = ease(M.alert, m.state === 'warn' || m.state === 'guard' ? 1 : m.state === 'scout' && calm ? 0.45 : 0, 7);
    M.growl = ease(M.growl, this.biting > 0 || m.state === 'cower' ? 1 : m.state === 'guard' ? 0.75 : m.state === 'warn' ? 0.45 : 0, 6);
    M.mark = ease(M.mark, m.state === 'mark' && calm && m.t > 0.5 ? 1 : 0, 5);
    M.wag = ease(M.wag, m.wag, 4);
    // The head turns to what he looks at; the body follows by itself where it wants to.
    const look = Number.isNaN(m.look) ? 0 : Math.atan2(Math.sin(m.look - this.dog.heading), Math.cos(m.look - this.dog.heading));
    M.look = ease(M.look, THREE.MathUtils.clamp(look, -1.3, 1.3), 5);
    const dog = this.sheru.root;
    dog.position.set(ox + this.dog.x, 0, -this.dog.y);
    this.dogFace = Math.atan2(Math.cos(this.dog.heading), -Math.sin(this.dog.heading));
    let a = this.dogFace - dog.rotation.y;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    dog.rotation.y += a * Math.min(1, dt * 10);
    this.sheru.act({
      phase: this.dogPhase, stride: this.dogStride, run: M.run, time: this.time, bark: m.bark, wag: M.wag,
      sit: M.sit, lie: M.lie, sniff: M.sniff, alert: M.alert * (1 - M.growl * 0.5), growl: M.growl, mark: M.mark,
      shake: m.shake > 0 ? Math.min(1, m.shake * 4) : 0, look: M.look, nod: m.state === 'lie' ? 0.12 : 0,
    });
    // Tugging at a leg: the whole dog jerks back and forth.
    if (this.biting > 0) dog.rotation.y += Math.sin(this.time * 26) * 0.12;
    dog.rotation.x = 0;
    if (lw && this.ride && lw.k > 0) dog.visible = dogBoard(this.sheru, this.ride, SEATS.sheru, lw.k, dog.position.x, dog.position.z, dog.rotation.y) && !lw.aboard;
  }

  /**
   * Indoors seen over Raj's shoulder the room needs a lid: a ceiling at the top of the walls with
   * a fascia closing the gap down to the lower walls, a fitting at every light (tubes in the mall
   * and stairwell, warm shades at home), ceiling tiles and a duct in the mall, and slow ceiling
   * fans at home. The top view looks down through it, so it is only shown in third person.
   */
  private buildCeiling(layout: string | null, W: number, D: number, lights: ReadonlyArray<[number, number, string, number]>): void {
    for (const m of [this.ceiling, this.ceilGlow]) {
      if (!m) continue;
      this.scene.remove(m);
      m.geometry.dispose();
    }
    for (const f of this.fans) {
      this.scene.remove(f);
      for (const c of f.children) (c as THREE.Mesh).geometry.dispose();
    }
    this.fans.length = 0;
    this.ceiling = this.ceilGlow = null;
    if (!layout) return;
    const mall = layout === 'mall';
    const top = mall ? 4.02 : 3.75;
    const b = new GeoBuilder();
    const g = new GeoBuilder();
    const plaster = mall ? '#23262b' : layout === 'flat' ? '#45433d' : layout === 'stairwell' ? '#3a3c38' : '#32343a';
    // Unlit: the lamps hang just under it, so shaded it would be black but for a spot round each.
    g.box(W + 0.8, 0.06, D + 0.6, 0, top + 0.03, -D / 2, plaster);
    // The walls carried on up to the ceiling, all round and over the rooms' own walls and doorways.
    const paint = PAINTS[this.world.level.layout];
    if (paint) {
      const [side, back] = layout === 'apartment' ? [3.4, 2.2] : layout === 'flat' ? [3, 3] : [3.2, 3.2];
      const thick = layout === 'apartment' ? 0.4 : 0.3;
      for (const sx of [-1, 1]) paintedWall(b, paint, thick, top, D, sx * (W / 2 + thick / 2), -D / 2, side);
      if (layout === 'apartment') {
        for (const sx of [-1, 1]) paintedWall(b, paint, W / 2 - 2, top, 0.3, sx * (W / 4 + 1), -D - 0.15, back);
        paintedWall(b, paint, 4, top, 0.3, 0, -D - 0.15, back);
      } else paintedWall(b, paint, W + 0.6, top, 0.3, 0, -D - 0.15, back);
      for (const sh of this.world.shelves) if (sh.kind === 3) paintedWall(b, paint, sh.hw * 2, top, sh.hh * 2, sh.x - W / 2, -sh.y, sh.hw > sh.hh ? 2.62 : 2.6);
      // Over the openings between them: [middle x, y, half width, height of the opening].
      const gaps: Array<[number, number, number, number]> = layout === 'flat' ? [[0, 6, 0.9, 2.3], [0, 14.2, 1, 2.3]]
        : layout === 'stairwell' ? [8, 19.5, D - 3.5].map((y, i) => [0, y + (i === 2 ? 1.45 : 1.75), 1.6, 2.62] as [number, number, number, number])
        : [[0, 11, 3, 3.38]];
      for (const [x, y, half, h] of gaps) paintedWall(b, paint, half * 2, top, 0.3, x, -y, h);
    }
    if (mall) {
      // Suspended tiles: a grid of dark runners, and a silver duct down one side.
      for (let x = -W / 2 + 2.4; x < W / 2; x += 2.4) b.box(0.04, 0.03, D, x, top - 0.02, -D / 2, '#8a877f');
      for (let z = 2.4; z < D; z += 2.4) b.box(W, 0.03, 0.04, 0, top - 0.02, -z, '#8a877f');
      b.surface = Surf.Metal;
      b.box(0.9, 0.5, D - 2, W / 2 - 1.6, top - 0.32, -D / 2, '#a9adb2');
      for (let z = 3; z < D - 1; z += 3) b.box(0.96, 0.06, 0.06, W / 2 - 1.6, top - 0.32, -z, '#7f8388');
      b.surface = Surf.Generic;
      // The exit sign hangs over the doors on two rods (from above, the mat on the floor marks the exit).
      for (const sx of [-0.4, 0.4]) b.box(0.04, top - 2.92, 0.04, sx, (top + 2.92) / 2, 0.34, '#2a2e34');
      exitSign(b, g, 0, 2.75, 0.34, -1);
    }
    for (const [x, y, col, i] of lights) {
      // (Lamps outside have their own posts.)
      if (i <= 0 || y < 0 || y > D) continue;
      const cool = col === '#dfe6ff' || col === '#e8f0ff' || col === '#f4f8ff';
      if (cool) {
        // A batten with its tube.
        b.box(1.3, 0.06, 0.16, x, top - 0.04, -y, '#cfd2d6');
        g.box(1.2, 0.05, 0.06, x, top - 0.09, -y, '#f4f8ff');
      } else {
        // A warm shade hanging on a short drop.
        b.box(0.02, 0.4, 0.02, x, top - 0.2, -y, '#2a2a2e');
        b.add(new THREE.CylinderGeometry(0.12, 0.26, 0.2, 12, 1, true), '#e8c890', x, top - 0.48, -y);
        g.add(new THREE.SphereGeometry(0.08, 8, 6), '#fff1c8', x, top - 0.5, -y);
      }
    }
    buildExitLid(this.world.level.layout, { b, glow: g, sign: (q) => void this.signs.push(q) }, W, this.annex, top);
    this.ceiling = new THREE.Mesh(b.build(), this.levelMat);
    this.ceiling.receiveShadow = true;
    this.ceilGlow = new THREE.Mesh(g.build(), this.glowMat);
    this.scene.add(this.ceiling, this.ceilGlow);
    if (layout === 'apartment' || layout === 'flat') {
      const spots: Array<[number, number]> = layout === 'flat' ? [[-1.5, 5], [1.5, 12]] : [[3, 10], [-3, 17]];
      for (const [x, y] of spots) {
        const fan = new THREE.Group();
        const fb = new GeoBuilder();
        fb.box(0.03, 0.3, 0.03, 0, -0.15, 0, '#3a3a3e');
        fb.add(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 10), '#8a7e6a', 0, -0.33, 0);
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2;
          fb.box(0.6, 0.012, 0.11, Math.cos(a) * 0.38, -0.34, Math.sin(a) * 0.38, '#7a6a52', 0, -a, 0.06);
        }
        // No shadow: two more passes for a blur nobody would see turning.
        const fm = new THREE.Mesh(fb.build(), this.levelMat);
        fan.add(fm);
        fan.position.set(x, top, -y);
        this.scene.add(fan);
        this.fans.push(fan);
      }
    }
  }

  /**
   * Light shafts: a dusty cone under each ceiling fitting, and in Raj's flat the police lights'
   * red and blue pouring up through the two windows. Each follows its light's level.
   */
  private buildShafts(layout: string | null, W: number, lights: ReadonlyArray<[number, number, string, number]>): void {
    if (this.shafts) {
      this.scene.remove(this.shafts.mesh);
      this.shafts.dispose();
      this.shafts = null;
    }
    if (!layout) return;
    const top = layout === 'mall' ? 4.02 : 3.75;
    const list: ShaftSpec[] = [];
    lights.forEach(([x, y, col, i], k) => {
      if (i <= 0 || y < 0 || y > this.world.level.depth) return;
      if (layout === 'flat' && col === '#8fb4ff') return; // the TV's glow is low down, not a beam
      const cool = col === '#dfe6ff' || col === '#e8f0ff' || col === '#f4f8ff';
      if (cool) {
        // Under a batten: long along the tube (x), narrow across it.
        const s = lampShaft(x, -y, top - 0.1, col, k, 0, layout === 'mall' ? 1 : 0.8);
        s.r0 = [0.12, 0.62];
        s.r1 = layout === 'mall' ? [1.9, 2.7] : [1.4, 2.0];
        list.push(s);
      } else list.push(lampShaft(x, -y, top - 0.56, col, k, 1.7, 0.7));
    });
    if (layout === 'flat') {
      // The police lights below the windows (lights 4 and 5) throw their colour up and in.
      lights.forEach(([x, y, col, i], k) => {
        if (i > 0 || k < 4) return;
        list.push({
          from: new THREE.Vector3(x - 0.1, 1.6, -y), to: new THREE.Vector3(W / 2 - 3.8, 2.9, -y),
          r0: [1.1, 0.7], r1: [1.7, 1.2], sides: 4, colour: col, light: k, strength: 1.5,
        });
      });
    }
    if (!list.length) return;
    this.shafts = new LightShafts(list);
    this.scene.add(this.shafts.mesh);
  }

  /** Whether a ground point (scene coordinates) is in the camera's view, with a margin. */
  private onScreen(x: number, z: number): boolean {
    const p = this.ndc.set(x, 0.3, z).project(this.camera);
    return p.z < 1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15;
  }

  private updatePopups(dt: number): void {
    for (let i = 0; i < POPUPS; i++) {
      const el = this.popEls[i]!;
      let life = this.popLife[i]!;
      if (life <= 0) continue;
      life -= dt / 1.1;
      this.popLife[i] = life;
      if (life <= 0) {
        el.hidden = true;
        continue;
      }
      this.tmp.copy(this.popPos[i]!).project(this.camera);
      const x = (this.tmp.x * 0.5 + 0.5) * this.w;
      const y = (-this.tmp.y * 0.5 + 0.5) * this.h - (1 - life) * 50;
      el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.opacity = String(Math.min(1, life * 2.5));
    }
  }
}

/**
 * A failing tube light: steady most of the time, then every few seconds a short stutter of
 * dips, as a real starter does. It used to strobe between full and 15% several times a second,
 * which read as the whole room flickering.
 */
export function dyingTube(t: number): number {
  const cycle = t % 5.3;
  if (cycle > 0.9) return 1;
  // About 0.9 s of stutter: dips to 40% in short steps.
  const step = Math.floor(t * 14);
  return ((step * 2654435761) >>> 0) % 3 === 0 ? 0.4 : 1;
}

/** A cheap repeatable hash of a grid spot, 0..1. */
function hash2(x: number, y: number): number {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Smooth value noise, 0..1. */
function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/**
 * Open ground as one gently coloured sheet instead of tiles: the palette blends in soft patches,
 * with an optional `worn` colour for trodden or rocky ground. Centred on the origin, `w` by `d`.
 */
export function noiseGround(w: number, d: number, palette: string[], worn: string | null): THREE.BufferGeometry {
  const nx = Math.max(2, Math.round(w / 1.2));
  const nz = Math.max(2, Math.round(d / 1.2));
  const g = new THREE.PlaneGeometry(w, d, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate(0, -0.02, 0);
  const pos = g.getAttribute('position');
  const cols = palette.map((c) => new THREE.Color(c));
  const wc = worn ? new THREE.Color(worn) : null;
  const out = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const n = noise2(x * 0.18, z * 0.18) * 0.7 + noise2(x * 0.6 + 9, z * 0.6 + 3) * 0.3;
    const t = n * (cols.length - 1);
    const k = Math.min(cols.length - 2, Math.floor(t));
    c.copy(cols[k]!).lerp(cols[k + 1]!, t - k);
    if (wc) c.lerp(wc, Math.max(0, noise2(x * 0.25 + 40, z * 0.25) - 0.55) * 1.6);
    out[i * 3] = c.r;
    out[i * 3 + 1] = c.g;
    out[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  const flat = g.toNonIndexed();
  g.dispose();
  flat.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(flat.getAttribute('position').count), 1));
  return flat;
}

/** Raj's look on foot: his right arm is built, because it holds his weapon. */
function armed(look: Look): Look {
  return { ...look, rightArm: true, fist: 'R' };
}
