import * as THREE from 'three';
import { CAMP_BACK_TENT_Y, stairFlights } from '../systems/foot';
import { GeoBuilder } from './geo';
import { dispenserIsland, forecourtDetail } from './forecourt';
import { noiseGround } from './groundSheet';
import { chillers, childBed, divider, fence, fireDrum, footProp, garland, NEIGHBOURS, pumpCanopy, templeCourt, type PropKit } from './footProps';
import { dressCamp, floodMast, gateLamp, yardMarks } from './footCamp';
import { openTaxi } from './carDoors';
import { exitSign, govtSign, LOT, parkingShell } from './staffParking';
import { noticeBoard, pot } from './society';
import { type SignReq } from './checkpoints';
import { deadLift, flatDoor } from './indoorSets';
import { FrontDoor } from './frontDoor';
import { PAINTS, against, buildEntry, buildExit, buildExitLid, coverWall, longWall, paintedWall } from './footExits';
import { Surf } from './surfaces';
import { armyTruck, campTent, car, playerVehicleGeo, stBus, twoWheeler, passerbyLook, type TentStyle } from './props';
import { Rng } from '../core/rng';
import { waterStrip } from './water';
import { Falls, wetRock } from './falls';
import { ghatCliff } from './terrain';
import { Butterflies, BUTTERFLIES } from './butterflies';
import { templeGround } from './templeYard';
import { canopyTree, palm, shrub, verge } from './flora';
import { addBoat, konkanLook } from './boats';
import { LightShafts, lampShaft, type ShaftSpec } from './shafts';
import { lantern, PLACES, type PlaceKit } from './footPlaces3d';
import { placeProp } from './placeProps';
import { ParkedCar } from './boarding';
import { CrowdMode } from './crowd';
import { Figure } from './rig';
import { seatFamily } from './seatedFamily';
import type { Foot3D } from './foot3d';

/** The walking levels as they are built: floors and walls, shelves and shops, open ground, ceilings and the light through the windows. */

/** Light for the places explored by day: sky and fog, the sun, the sky light, and the exposure. */
/** The Igatpuri and Khandala falls: middle and width of each sheet of water. */
const FALL_SHEETS = [[-2.4, 1.5], [0.4, 2.6], [3.1, 1.1]] as const;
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
/**
 * 3D view of an on-foot section: a dark supermarket lit by flickering tubes and Raj's torch.
 * Shares the game's WebGL renderer; the level geometry is rebuilt per layout.
 */
/** Shelf kinds tall enough to block the shoulder camera (see Shelf.kind in systems/foot.ts). */
/** Where the stalled state buses were going. */
const BUS_BOARDS = ['PUNE - MAHABALESHWAR', 'MUMBAI - IGATPURI', 'THANE - LONAVALA'];
/** Where the lamp over a camp's gate hangs: x in the scene, and metres into the level. */
export const GATE_LAMP: readonly [number, number] = [2.75, -0.1];
/** Lanterns along the river by night: at the head of the ghat steps, by the net racks and by two huts. */
export const RIVER_LAMP_Y = 1.95;
export const RIVER_LAMPS = (W: number, D: number): Array<[number, number, string, number]> => [
  [W / 2 - 5.5, D - 6.5, '#ffb860', 15], [-1.6, D - 5.9, '#ffb860', 15], [-W / 2 + 5.3, 21, '#ffb860', 13], [-W / 2 + 5.3, 13.6, '#ffb860', 10],
];
/** The roadblock's street lamps: on poles over the shoulders, alternating sides. */
export function ROADBLOCK_LAMPS(W: number): Array<[number, number, string, number]> {
  return [[-(W / 2 - 1.1), 5, '#fff1c4', 11], [W / 2 - 1.1, 15, '#ffd9a0', 10], [-(W / 2 - 1.1), 25, '#ffd9a0', 10]];
}

/** Floor, outer walls and the way out, for each kind of place. */
export function buildFloor(f3: Foot3D, b: GeoBuilder, g: GeoBuilder, W: number, D: number): void {
  const layout = f3.world.level.layout;
  const sign = (q: SignReq): void => void f3.signs.push(q);
  const place = PLACES[layout];
  f3.frontDoor?.dispose();
  f3.frontDoor = null;
  f3.annex = place ? place.ground(placeKit(f3, b, g), W, D) : buildExit(layout, { b, glow: g, sign }, W, D);
  f3.entry = buildEntry(layout, { b, glow: g, sign }, W);
  if (place) return;
  if (layout === 'temple' || layout === 'falls' || layout === 'shore') {
    buildOpenGround(f3, b, g, W, D);
    return;
  }
  if (layout === 'mall') {
    // Polished tiles that catch the few lamps still working; painted plaster walls.
    b.surface = Surf.Tile;
    for (let x = 0; x < W; x += 2) for (let y = 0; y < D; y += 2) {
      b.box(2, 0.05, 2, -W / 2 + x + 1, -0.025, -(y + 1), (x + y) % 4 === 0 ? '#8f897c' : '#7f796d');
    }
    b.surface = Surf.Generic;
    b.box(W + 1, 4.02, 0.4, 0, 2.01, -D - 0.2, '#a9a89e'); // 2 cm taller than the side walls, so their tops don't meet flush at the corners
    for (const s of [-1, 1]) {
      b.box(0.4, 4, D + 1, s * (W / 2 + 0.2), 2, -D / 2, '#a19f94');
      b.box(0.03, 0.9, D, s * (W / 2 - 0.015), 0.45, -D / 2, '#6c7474');
      b.box(0.05, 0.05, D, s * (W / 2 - 0.02), 0.92, -D / 2, '#8f959a');
    }
    for (const s of [-1, 1]) {
      b.box(W / 2 - 2, 1.0, 0.3, s * (W / 4 + 1), 0.5, 0.15, '#4a4e58');
      b.box(W / 2 - 2, 0.04, 0.32, s * (W / 4 + 1), 1.0, 0.15, '#2a2e38');
    }
    // The shop's green band round the walls, and the chillers along the back.
    for (const s of [-1, 1]) {
      b.box(0.02, 0.5, D, s * (W / 2 - 0.01), 3.1, -D / 2, '#1f7a45');
      b.box(0.024, 0.06, D, s * (W / 2 - 0.012), 2.82, -D / 2, '#e8b63a');
    }
    b.box(W, 0.5, 0.02, 0, 3.2, -D + 0.01, '#1f7a45');
    sign({ title: 'MAHA BAZAAR', sub: 'Everything for the home', bg: '#c8281f', fg: '#ffe9a0', w: 4.6, h: 0.72, x: 0, y: 3.42, z: -D + 0.04 });
    chillers(kit(f3, b, g), W, -D);
    // The SUV waits outside, by the doors.
    parkedRig(f3, b, -5.2, 3.7);
    return;
  }
  if (layout === 'apartment') {
    // Lobby in polished stone, the office in wood, then the parking's bare concrete with painted bays.
    for (let x = 0; x < W; x += 1) for (let y = 0; y < LOT.from; y += 1) {
      const office = x < 7 && y >= 5.5 && y < 10;
      const col = office ? (y % 2 ? '#8a6a4a' : '#7f6243')
        : (x + y) % 2 ? '#d2ccbf' : '#c6bfb0';
      b.surface = office ? Surf.Wood : Surf.Tile;
      b.box(1, 0.05, 1, -W / 2 + x + 0.5, -0.025, -(y + 0.5), col);
    }
    b.surface = Surf.Generic;
    parkingShell({ b, glow: g, sign });
    // Walls round the lobby and the parking, the stairs at the front, the gate at the back.
    const paint = PAINTS.apartment!;
    for (const sx of [-1, 1]) {
      paintedWall(b, paint, 0.4, 3.4, D + 0.3, sx * (W / 2 + 0.2), -D / 2 - 0.15);
      paintedWall(b, paint, W / 2 - 1.2, 1, 0.3, sx * (W / 4 + 0.6), 0.15);
    }
    b.surface = Surf.Generic;
    // (The shutter between the lobby and the parking moves: footLifts.ts.)
    // Lobby: letter boxes, the society notice board, a potted palm, the office's sign.
    for (let i = 0; i < 6; i++) {
      b.rbox(0.14, 0.32, 0.36, W / 2 - 0.07, 1.6 - (i % 2) * 0.34, -4.6 - Math.floor(i / 2) * 0.38, i % 5 === 3 ? '#7a3428' : '#3f6aa8', 0.012, 1);
      b.box(0.01, 0.022, 0.22, W / 2 - 0.145, 1.67 - (i % 2) * 0.34, -4.6 - Math.floor(i / 2) * 0.38, '#1c1f24');
    }
    noticeBoard(b, new Rng(23), 5.4, -10.72, 0);
    pot(b, new Rng(8), W / 2 - 1, 0, -8, true);
    // The dead lift in its shaft, facing the lobby, out of use like the one upstairs.
    against({ b, glow: g, sign }, W / 2 - 4.31, -2.2, -Math.PI / 2, (k) => deadLift(k, 0, 0));
    sign({ title: 'SOCIETY OFFICE', sub: 'Mon to Sat, 10 to 1', bg: '#2f5a98', fg: '#f2ecdc', w: 1.4, h: 0.34, x: -W / 2 + 7.17, y: 2.3, z: -7.8, ry: Math.PI / 2 });
    // The lock box on the office wall, its little door hanging open on the hooks.
    b.surface = Surf.None;
    b.rbox(0.5, 0.6, 0.12, -W / 2 + 5.4, 1.45, -5.72, '#5a5e66', 0.015, 1);
    b.box(0.44, 0.54, 0.02, -W / 2 + 5.4, 1.45, -5.785, '#2a2d33');
    b.box(0.48, 0.58, 0.02, -W / 2 + 5.12, 1.45, -5.98, '#6a6e76', 0, 1.25, 0);
    for (let i = 0; i < 8; i++) b.box(0.02, 0.07, 0.012, -W / 2 + 5.24 + (i % 4) * 0.11, 1.56 - Math.floor(i / 4) * 0.2, -5.8, i % 3 ? '#c9a24a' : '#c2c7cc');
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
    for (const [y0, y1] of [[0, 2.8], [5.2, 9.8], [12.2, D]] as Array<[number, number]>) paintedWall(b, paint, 0.3, 3, y1 - y0, W / 2 + 0.15, -(y0 + y1) / 2);
    for (const y of [4, 11]) {
      coverWall(b, paint.dado, 0.3, 2.4, W / 2 + 0.15, -y, 0, 0.9, 'ends', undefined, 0.002);
      b.box(0.324, 0.1, 2.4, W / 2 + 0.15, 0.05, -y, '#4a3a30');
      coverWall(b, paint.wall, 0.3, 2.4, W / 2 + 0.15, -y, 2.4, 3, 'ends', undefined, 0.002);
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
    coverWall(b, paint.wall, 2, 0.3, 0, -D - 0.15, 2.4, 3, 'ends', undefined, 0.002);
    // The front door (its leaves move: frontDoor.ts), a marigold toran over it; beside it the calendar and the hook for the keys.
    f3.frontDoor = new FrontDoor(D, f3.mat);
    f3.scene.add(f3.frontDoor.group);
    garland(b, -0.92, 0.92, 2.3, -D + 0.2, 0.16);
    sign({ title: '22', sub: 'DECEMBER', bg: '#f2ead6', fg: '#b8281f', w: 0.42, h: 0.42, x: 1.75, y: 1.75, z: -D + 0.012 });
    b.surface = Surf.Wood;
    b.box(0.34, 0.07, 0.03, 2.5, 1.62, -D + 0.02, '#6a4630');
    b.surface = Surf.None;
    for (let i = 0; i < 3; i++) b.box(0.015, 0.09, 0.015, 2.4 + i * 0.1, 1.56, -D + 0.045, i === 1 ? '#c8281f' : '#c9a24a');
    // Rugs with their borders and fringes, the family's photographs.
    b.surface = Surf.Fabric;
    for (const [x, z, w, d, c, e] of [[0.6, -4.4, 2.4, 1.5, '#8a3f4a', '#d8b46a'], [-2.4, -9.6, 2.6, 2.2, '#3f6a5a', '#d8c48a']] as const) {
      b.box(w, 0.012, d, x, 0.006, z, e);
      b.box(w - 0.16, 0.014, d - 0.16, x, 0.008, z, c);
      b.box(w - 0.5, 0.016, d - 0.5, x, 0.009, z, e);
      b.box(w - 0.56, 0.018, d - 0.56, x, 0.01, z, c);
      for (let i = 0; i < d / 0.06; i++) for (const q of [-1, 1]) b.box(0.07, 0.006, 0.02, x + q * (w / 2 + 0.03), 0.004, z - d / 2 + 0.03 + i * 0.06, '#e8dcc0');
    }
    b.surface = Surf.Wood;
    for (const [i, [z, y, w, h]] of ([[-7.0, 1.75, 0.5, 0.4], [-7.6, 1.95, 0.34, 0.44], [-7.62, 1.45, 0.34, 0.28], [-8.15, 1.7, 0.42, 0.52]] as const).entries()) {
      b.box(0.03, h, w, -W / 2 + 0.02, y, z, ['#6a4630', '#c8a050', '#6a4630', '#3a2a20'][i]!);
      b.box(0.034, h - 0.08, w - 0.08, -W / 2 + 0.021, y, z, '#ece4d0');
      b.box(0.036, h - 0.16, w - 0.16, -W / 2 + 0.022, y, z, ['#7a9ab0', '#c88a6a', '#8aa878', '#b8a070'][i]!);
      for (let k = 0; k <= i % 3; k++) {
        const u = (k - (i % 3) / 2) * 0.09;
        b.ellipsoid(0.006, 0.032, 0.026, -W / 2 + 0.041, y + 0.02, z + u, '#a8744e', 8);
        b.ellipsoid(0.006, 0.05, 0.045, -W / 2 + 0.041, y - 0.07, z + u, ['#8a2f4a', '#2f5a86', '#e0a830'][k]!, 8);
      }
    }
    b.surface = Surf.Generic;
    return;
  }
  if (layout === 'stairwell') {
    // Terrazzo landings between real flights, painted walls, the neighbours' doors on both sides.
    const st = f3.stairs!;
    for (const [y0, y1] of st.landings(0, D)) {
      const n = Math.max(1, Math.round(y1 - y0));
      const d = (y1 - y0) / n;
      b.surface = Surf.Tile;
      for (let x = 0; x < W; x += 1) for (let i = 0; i < n; i++) b.box(1, 0.05, d, -W / 2 + x + 0.5, -0.025, -(y0 + (i + 0.5) * d), (x * 3 + i * 7) % 5 < 2 ? '#8e8a82' : '#86827a');
    }
    const paint = PAINTS.stairwell!;
    const cuts = [0, ...st.pieces(0, D).map(([, y1]) => y1)];
    for (const s2 of [-1, 1]) longWall(b, paint, 3.2, 0.3, s2 * (W / 2 + 0.15), cuts);
    for (const s2 of [-1, 1]) paintedWall(b, paint, W / 2 - 1, 3.2, 0.3, s2 * (W / 4 + 0.5), -D - 0.15);
    coverWall(b, paint.wall, 2, 0.3, 0, -D - 0.15, 2.5, 3.2, 'ends', undefined, 0.002);
    for (const s2 of [-1, 1]) paintedWall(b, paint, W / 2 - 0.9, 1, 0.3, s2 * (W / 4 + 0.75), 0.15);
    // The faces of the walls that close in on each flight carry the line and the skirting on, and say which floor f3 is.
    const side = W / 2 - 1.6;
    st.flights.forEach(([y0], i) => {
      for (const s2 of [-1, 1]) {
        b.box(side, 0.05, 0.016, s2 * (1.6 + side / 2), 1.15, -y0 + 0.008, paint.line);
        b.box(side, 0.1, 0.02, s2 * (1.6 + side / 2), 0.05, -y0 + 0.01, '#4a3a30');
      }
      sign({ title: `${3 - i}`, sub: ['3RD FLOOR', '2ND FLOOR', '1ST FLOOR'][i]!, bg: '#7a3428', fg: '#f2ecdc', w: 0.62, h: 0.62, x: -(1.6 + side / 2), y: 1.95, z: -y0 + 0.02 });
      sign({ title: i < 2 ? `TO ${['2ND', '1ST'][i]} FLOOR` : 'TO GROUND FLOOR', bg: '#2a2320', fg: '#e8c878', w: 1.3, h: 0.2, x: 1.6 + side / 2, y: 2.05, z: -y0 + 0.02 });
    });
    // The doors, a few left standing open as people ran.
    const kit = { b, glow: g, sign };
    [2.5, 6, 14, 17.5, 26, 29.5].forEach((y, i) => [-1, 1].forEach((s2, j) => {
      const n = i * 2 + j;
      against(kit, s2 * W / 2, -y, -s2 * Math.PI / 2, (k) => flatDoor(k, 0, 0, ['#6a4a32', '#7a2f2a', '#3f6a72', '#5a4a6a', '#7a5a3a'][n % 5]!, NEIGHBOURS[i >> 1]![(i % 2) * 2 + j]!, n % 5 === 3 ? 0.4 : 0));
    }));
    // The lift on the middle landing, under maintenance: board, tape, a cone and the lift man's tools.
    against(kit, -W / 2 + 0.01, -15.6, Math.PI / 2, (k) => deadLift(k, 0, 0));
    // Night through the concrete jali on each landing; the meters, their pipes, and the rising main.
    for (const [y, s2] of [[4.25, -1], [12.6, 1], [27.75, -1]] as const) against(kit, s2 * W / 2, -y, -s2 * Math.PI / 2, (k) => {
      k.glow.box(0.9, 0.9, 0.01, 0, 2.2, 0.006, '#22304c');
      k.b.surface = Surf.Concrete;
      for (let i = 0; i <= 5; i++) {
        k.b.box(0.045, 0.94, 0.06, -0.45 + i * 0.18, 2.2, 0.03, '#a8a290');
        k.b.box(0.94, 0.045, 0.06, 0, 1.75 + i * 0.18, 0.03, '#a8a290');
      }
    });
    for (const [y, s2] of [[7.3, 1], [15.75, 1], [24.4, 1]] as const) against(kit, s2 * W / 2, -y, -s2 * Math.PI / 2, (k) => {
      k.b.surface = Surf.None;
      for (let i = 0; i < 4; i++) {
        k.b.rbox(0.2, 0.28, 0.11, -0.36 + i * 0.24, 1.72, 0.06, '#3a3d42', 0.02, 1);
        k.b.box(0.13, 0.07, 0.006, -0.36 + i * 0.24, 1.78, 0.118, '#d8d4c4');
        k.b.box(0.016, 1.2, 0.016, -0.36 + i * 0.24, 2.46, 0.02, '#8f959a');
      }
    });
    for (const s2 of [-1, 1]) for (const [y0, y1] of st.landings(0, D)) if (y1 - y0 > 2) b.cylinder(0.05, 3.7, s2 * (W / 2 - 0.08), 1.86, -y0 - 0.16, '#7a5a48', 8);
    b.surface = Surf.Generic;
    exitSign(b, g, 0, 2.4, -D + 0.1);
    return;
  }
  if (layout === 'roadblock') {
    // Four-lane highway: asphalt, lane dashes, shoulders, and fields beyond the edges.
    b.box(W + 60, 0.02, D + 60, 0, -0.06, -D / 2, '#3b4a32');
    const tar = noiseGround(W, D, ['#46474c', '#4b4c51', '#505156'], null);
    b.surface = Surf.Asphalt;
    b.addBuilt(tar, new THREE.Matrix4().makeTranslation(0, 0.02, -D / 2));
    tar.dispose();
    b.surface = Surf.Generic;
    // The road they came by runs on behind them.
    const back = 34;
    b.surface = Surf.Asphalt;
    b.box(W, 0.02, back, 0, -0.01, back / 2, '#4a4b50');
    b.surface = Surf.Generic;
    for (const x of [-W / 2 + 5.4, W / 2 - 5.4]) for (let y = 1 - 30; y < D; y += 6) b.box(0.15, 0.01, 3, x, 0.006, -y - 1.5, '#e8e4d8');
    for (const s of [-1, 1]) {
      b.box(0.25, 0.01, D + back, s * (W / 2 - 0.6), 0.006, (back - D) / 2, '#f2c230');
      // Crash barrier along the edge.
      for (let y = -back + 1; y < D; y += 3) b.box(0.12, 0.7, 0.12, s * (W / 2 + 0.2), 0.35, -y, '#9aa0a6');
      b.box(0.08, 0.3, D + back, s * (W / 2 + 0.2), 0.6, (back - D) / 2, '#c9ced4');
    }
    // A pile of tyres still burning on the tarmac far ahead, and a toppled sign board.
    for (const [tx, tz, ty] of [[3.6, -D + 2.6, 0.12], [4.3, -D + 3.1, 0.12], [3.9, -D + 3.0, 0.36]] as Array<[number, number, number]>) {
      b.add(new THREE.TorusGeometry(0.34, 0.13, 6, 12), '#161616', tx, ty, tz, Math.PI / 2, 0, 0);
    }
    f3.fires.blaze(3.95, 0.3, -D + 2.9, 1.7, 0.42);
    b.box(3, 1.2, 0.1, -W / 2 + 2, 0.3, -D + 6, '#1f8a4f', -1.2, 0.3, 0);
    parkedRig(f3, b, 0, 4.2);
    roadblockDressing(b, g, W, D, f3.world.shelves, (x, y, r) => f3.world.blocked(x + W / 2, y, r));
    return;
  }
  // Outdoors: asphalt or yard, and the highway or the camp road in front.
  const yard = layout === 'gates' || layout === 'camp';
  const sheet = noiseGround(W, D, yard ? ['#66553f', '#6e5b45', '#735f47'] : ['#434449', '#48494e', '#4d4e53'], yard ? '#7a6850' : null);
  b.surface = yard ? Surf.Sand : Surf.Asphalt;
  b.addBuilt(sheet, new THREE.Matrix4().makeTranslation(0, 0.02, -D / 2));
  sheet.dispose();
  b.surface = Surf.Generic;
  // Ground beyond the edges, so the view never ends in black.
  b.box(W + 60, 0.02, D + 60, 0, -0.06, -D / 2, yard ? '#4c4232' : '#3b4a32');
  if (!yard) {
    // Forecourt markings and the highway at the front.
    for (const x of [-9, -3, 3, 9]) b.box(0.1, 0.01, 6, x, 0.006, -11, '#e8e4d8');
    forecourtDetail(b, W);
    b.box(W + 60, 0.03, 6, 0, -0.01, 2.2, '#2e2f33');
    for (let x = -W / 2 - 28; x < W / 2 + 28; x += 6) b.box(3, 0.01, 0.15, x, 0.012, 2.2, '#e8e4d8');
    // Hedge and a low wall round the back and sides.
    const hedge = new Rng(41);
    const bush = (x: number, z: number): void => b.puff(hedge.range(0.5, 0.66), x + hedge.range(-0.1, 0.1), hedge.range(0.42, 0.56), z + hedge.range(-0.1, 0.1), ['#35552c', '#3e6234', '#2f4d28'][hedge.int(0, 3)]!, 1.05, hedge.int(0, 900));
    b.surface = Surf.Leaf;
    for (const s of [-1, 1]) for (let y = 0.4; y < D; y += 0.62) bush(s * (W / 2 + 0.4), -y);
    for (let x = -W / 2; x <= W / 2; x += 0.62) bush(x, -D - 0.4);
    b.surface = Surf.Concrete;
    for (const s of [-1, 1]) b.box(0.3, 0.32, D + 0.6, s * (W / 2 + 0.06), 0.16, -D / 2, '#8f897c');
    b.box(W + 0.3, 0.32, 0.3, 0, 0.16, -D - 0.06, '#8f897c');
    b.surface = Surf.Generic;
    // Canopy frame over the pumps: beams only, so the camera sees under it, with lit strips.
    for (const x of [-9, 9]) b.box(0.3, 0.4, 7, x, 4.6, -11, '#e6e2da');
    // Cross beams sit 2 cm under the side beams and stop short of their outer faces, so no faces share a plane.
    for (const z of [-8, -14]) b.box(18.26, 0.4, 0.3, 0, 4.58, z, '#e6e2da');
    for (const z of [-8, -14]) g.box(18, 0.08, 0.12, 0, 4.38, z, '#f4f8ff');
    // The price board on its two posts by the road.
    b.surface = Surf.None;
    for (const e of [-1, 1]) b.cylinder(0.09, 5.2, W / 2 - 1.7 + e * 0.75, 2.6, -1.5, '#9aa0a8', 10);
    b.rbox(2.2, 2.7, 0.24, W / 2 - 1.7, 6.2, -1.5, '#1f7a45', 0.05, 2);
    b.box(2.24, 0.09, 0.26, W / 2 - 1.7, 6.62, -1.5, '#e8b63a');
    b.surface = Surf.Generic;
    for (const f of [1, -1]) {
      const [bz, ry] = [-1.5 + f * 0.13, f > 0 ? 0 : Math.PI];
      sign({ title: 'SAHYADRI FUELS', bg: '#1f7a45', fg: '#ffffff', w: 2.0, h: 0.6, x: W / 2 - 1.7, y: 7.1, z: bz, ry });
      sign({ title: 'PETROL 106.31', bg: '#14181e', fg: '#ffb02e', w: 1.9, h: 0.44, x: W / 2 - 1.7, y: 6.25, z: bz, ry });
      sign({ title: 'DIESEL 92.76', bg: '#14181e', fg: '#ffb02e', w: 1.9, h: 0.44, x: W / 2 - 1.7, y: 5.7, z: bz, ry });
      sign({ title: 'NO STOCK', bg: '#c8281f', fg: '#ffffff', w: 1.9, h: 0.36, x: W / 2 - 1.7, y: 5.16, z: bz, ry });
    }
    // Lamps on goose necks over the shop's sign, and one on a post by the back wall.
    for (const x of [-6.6, -5, -3.4]) {
      b.tube([[x, 3.62, -21.35], [x, 3.95, -21.1], [x, 3.95, -20.75], [x, 3.8, -20.6]], 0.022, '#2a2d31', 0, 7);
      b.cylinder(0.13, 0.12, x, 3.74, -20.6, '#2a2d31', 14, 0.04);
      g.cylinder(0.1, 0.02, x, 3.675, -20.6, '#ffe2b0', 14);
    }
    b.cylinder(0.06, 3.5, 2.6, 1.75, -D + 0.9, '#4a4e54', 10);
    b.tube([[2.6, 3.4, -D + 0.9], [2.6, 3.62, -D + 1.0], [2.6, 3.6, -D + 1.3]], 0.03, '#4a4e54', 0, 7);
    b.rbox(0.2, 0.08, 0.4, 2.6, 3.56, -D + 1.35, '#5a5e64', 0.03, 1);
    g.box(0.14, 0.02, 0.32, 2.6, 3.51, -D + 1.35, '#ffe2a8');
    parkedRig(f3, b, -4.5, 2.4);
    return;
  }
  // Camp gates: chain-link fence round the yard, the camp gate and towers at the front.
  f3.wires = fence(b, [[-W / 2, 0, -W / 2, -D], [W / 2, 0, W / 2, -D], [-W / 2, -D, W / 2, -D]], 2.6);
  if (f3.wires) f3.scene.add(f3.wires);
  // Camp wall and the steel gate behind the exit, kept low so the camera sees over them.
  for (const sx of [-1, 1]) {
    b.box(W / 2 - 2.5, 1.4, 0.6, sx * (W / 4 + 1.25), 0.7, 0.6, '#8d8676');
    b.box(1.2, 1.9, 1.2, sx * 3.0, 0.95, 0.7, '#7d7666');
  }
  // (Where the mission moves the gate, its leaves are in footLifts.ts.)
  if (!f3.world.tasks.lifts.some((l) => l.def.kind === 'gate')) {
    b.box(4.6, 1.3, 0.2, 0, 0.65, 0.75, '#5a6a56');
    for (let x = -2; x <= 2; x += 0.5) b.box(0.06, 1.3, 0.24, x, 0.65, 0.72, '#3e4a3c');
  }
  // Floodlight masts at the back corners: dark until the generator runs. And the lamp over the gate.
  for (const sx of [-1, 1]) if (layout !== 'camp' || sx > 0) floodMast(b, sx * (W / 2 - 1), -D + 1, -sx * 0.6);
  gateLamp(b, g, GATE_LAMP[0], -GATE_LAMP[1]);
  // Barbed wire coil on top of the wall.
  for (let x = -W / 2 + 1; x < W / 2 - 1; x += 0.7) if (Math.abs(x) > 2.6) b.box(0.5, 0.18, 0.5, x, 1.5, 0.6, '#9aa0a6', 0, x, 0.5);
  if (layout === 'camp') {
    dressCamp(kit(f3, b, g), f3.marks, f3.halos, W, D);
    return;
  }
  yardMarks(f3.marks, W, D, W + D);
  parkedRig(f3, b, -W / 2 + 4.5, -3.5);
  // Oil drums with fires in them, the only light in the yard.
  for (const t of f3.world.things) if (t.kind === 'drum') fireDrum(kit(f3, b, g), t.x - W / 2, -t.y);
}

/** What the furniture is built with (see footProps.ts). */
export function kit(f3: Foot3D, b: GeoBuilder, g: GeoBuilder): PropKit {
  return { b, glow: g, goods: f3.goods, fire: f3.fires, level: f3.world.level, sign: (q) => void f3.signs.push(q) };
}

/** The same for a whole place (see footPlaces3d.ts). */
export function placeKit(f3: Foot3D, b: GeoBuilder, g: GeoBuilder): PlaceKit {
  return {
    ...kit(f3, b, g),
    marks: f3.marks,
    park: (x, z, ry) => parkedRig(f3, b, x, z, ry),
    sheet: (w, d, palette, worn, x, z, y = 0) => {
      const s = noiseGround(w, d, palette, worn);
      b.addBuilt(s, new THREE.Matrix4().makeTranslation(x, 0.02 + y, z));
      s.dispose();
    },
  };
}

/**
 * Ground for the places explored by day. The temple: worn stone flags, steps up from the road and
 * a drop into the valley mist on the left. The falls: grass and gravel, a cliff at the back with
 * the water coming down. The shore: sand (or a mud bank on a river, rock on the headland) running
 * into the water.
 */
export function buildOpenGround(f3: Foot3D, b: GeoBuilder, g: GeoBuilder, W: number, D: number): void {
  const L = f3.world.level;
  const layout = L.layout;
  const shore = L.shore ?? 'sea';
  const ground = layout === 'falls' ? ['#5f7044', '#667a4a', '#586a40']
    : shore === 'river' ? ['#7a6a50', '#746448', '#806e54'] : shore === 'lighthouse' ? ['#6e6a62', '#66625a', '#74706a'] : ['#d8c49a', '#d2bd92', '#dccaa2'];
  const surf = layout === 'falls' || shore === 'lighthouse' ? Surf.Grass : Surf.Sand;
  b.surface = surf;
  if (layout === 'temple') {
    templeGround(b, g, W, D);
  } else {
    const sheet = noiseGround(W, D, ground, layout === 'falls' ? '#7a7a5c' : shore === 'lighthouse' ? '#6e6a5a' : null);
    b.addBuilt(sheet, new THREE.Matrix4().makeTranslation(0, 0, -D / 2));
    sheet.dispose();
  }
  if (layout === 'falls' || shore === 'lighthouse') dressMeadow(f3, b, W, D);
  // The world beyond the edges: hills, fields or beach, so the view never ends in black.
  b.surface = layout === 'shore' && shore === 'sea' ? Surf.Sand : Surf.Grass;
  b.box(W + 80, 0.02, D + 80, 0, -0.07, -D / 2, layout === 'shore' && shore === 'sea' ? '#cdb88c' : layout === 'temple' ? '#56603e' : '#4e5e38');
  b.surface = Surf.Asphalt;
  // The road at the front, where the SUV waits.
  b.box(W + 80, 0.03, 6, 0, -0.01, 2.6, '#34353a');
  for (let x = -W / 2 - 36; x < W / 2 + 36; x += 6) b.box(3, 0.01, 0.15, x, 0.012, 2.6, '#e8e4d8');
  b.surface = 0;
  parkedRig(f3, b, -W / 2 + 5, 2.6);
  if (layout === 'temple') {
    templeCourt(b, W, D);
    // Marigolds strung between tall bamboos at the bell posts, over head height.
    for (const y of [11, 16, 21]) {
      for (const s of [-1, 1]) b.cylinder(0.035, 3.5, s * 2.6 + s * 0.17, 1.75, -y - 0.12, '#b0905a', 8, 0.028);
      garland(b, -2.77, 2.77, 3.42, -y - 0.12, 0.42);
    }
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
    // The cliff runs out into wooded shoulders of the hill on both sides.
    b.surface = Surf.Leaf;
    for (const s of [-1, 1]) for (const [i, [dx, r, h, dz]] of ([[-3, 9, 15, 5], [5, 11, 13, 1], [15, 12, 10, 4], [26, 13, 6.5, 0], [38, 12, 3.5, 3]] as const).entries()) {
      b.puff(r, s * ((W + 34) / 2 + dx), h * 0.32, -D - 7 - dz, ['#41653a', '#4a7040', '#385a33'][i % 3]!, (h * 0.75) / r, i * 5 + s);
    }
    b.surface = Surf.Rock;
    for (const [x, w] of FALL_SHEETS) wetRock(b, x, w, 13.4, -D - 0.15);
    b.surface = Surf.Generic;
    f3.falls = new Falls({ sheets: FALL_SHEETS, height: 13.6, throwOut: 1.1, rainbow: true });
    f3.falls.mesh.position.set(0, 0, -D + 0.1);
    f3.scene.add(f3.falls.mesh);
    f3.waterGeo = waterStrip(-7, 7, -D + 0.4, -D + 5.6, 0.03, '#3f6f7c', false);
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
  f3.waterGeo = sea;
  // Wet, darker sand where the waves reach.
  b.surface = Surf.Sand;
  if (shore === 'sea') b.box(W + 80, 0.012, 3.2, 0, -0.004, z0 + 0.6, '#b8a47c');
  b.surface = 0;
  if (shore === 'river') {
    // A ghat: broad stone steps down to the water, and the far bank.
    b.surface = Surf.Rock;
    for (let i = 0; i < 4; i++) for (let q = 0; q < 4; q++) b.rbox(1.2, 0.22, 0.72, W / 2 - 4.6 + q * 1.21, 0.07 - i * 0.055, -D + 6.5 - i * 0.68, ['#8f8778', '#988f80', '#857d6f'][(i * 2 + q) % 3]!, 0.03, 1);
    for (const e of [-1, 1]) {
      b.rbox(0.44, 0.62, 0.44, W / 2 - 2.8 + e * 2.7, 0.3, -D + 6.5, '#8a8272', 0.04, 1);
      b.rbox(0.54, 0.12, 0.54, W / 2 - 2.8 + e * 2.7, 0.64, -D + 6.5, '#9a9284', 0.03, 1);
    }
    b.box(W + 80, 1.2, 10, 0, 0.3, -D - 30, '#5a6a3e');
    if (!f3.world.level.time) {
      // By night: storm lanterns on bamboo at the head of the steps and by two of the huts.
      for (const [x, y] of RIVER_LAMPS(W, D)) {
        const s = x > 0 ? 1 : -1;
        b.surface = Surf.Wood;
        b.cylinder(0.035, 2.3, x + s * 0.26, 1.15, -y, '#a08a54', 8, 0.03);
        b.tube([[x + s * 0.26, 2.2, -y], [x + s * 0.12, 2.26, -y], [x, 2.16, -y]], 0.016, '#8f7a48', 0.3, 6);
        lantern(b, g, x, RIVER_LAMP_Y + 0.14, -y);
      }
    }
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
export function dressMeadow(f3: Foot3D, b: GeoBuilder, W: number, D: number): void {
  const fw = f3.world;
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
  f3.butterflies = new Butterflies();
  f3.butterflies.scatter(flowers);
  f3.butterflies.setCount(Math.min(BUTTERFLIES, flowers.length));
  f3.butterflies.size = 0.5;
  f3.scene.add(f3.butterflies.mesh);
}

/**
 * A survivor going about their day. The first few have full bodies like Raj's, breathe and look
 * round; on the smallest devices, and past the first few, they stand in the camp's crowd mesh.
 */
export function standPerson(f3: Foot3D, cx: number, cz: number, seed: number): void {
  const full = GeoBuilder.facade ? 8 : 0;
  if (f3.campers.count < full) {
    f3.campers.add(f3.mat, cx, cz, seed);
    return;
  }
  const rng = new Rng(seed + 11);
  // Rounded even on Low graphics: there are a dozen of them, and Raj walks right up to them.
  const { thin } = GeoBuilder;
  const detail = Figure.crowdDetail;
  [GeoBuilder.thin, Figure.crowdDetail] = [0, 'mid'];
  f3.peopleB?.add(new Figure(passerbyLook(rng, true), f3.mat, undefined, 'crowd'), cx, cz, rng.range(0, Math.PI * 2), { mode: CrowdMode.Idle, seed: rng.range(0, 1) });
  [GeoBuilder.thin, Figure.crowdDetail] = [thin, detail];
}

/** Raj's SUV parked at the edge, with the family inside. */
export function parkedRig(f3: Foot3D, _b: GeoBuilder, x: number, z: number, ry = Math.PI / 2, empty = false): void {
  if (f3.rig) {
    f3.scene.remove(f3.rig);
    f3.rig.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
  }
  f3.rig = new THREE.Group();
  // Inside the camp the SUV only stands in the motor pool; everywhere else they leave in it.
  const stays = f3.world.level.layout === 'camp';
  if (stays) {
    const body = new THREE.Mesh(playerVehicleGeo('rig', f3.paint), f3.mat);
    body.castShadow = true;
    f3.rig.add(body);
  }
  // Tanvi, Lara and Sheru wait inside; Raj is the one out on foot.
  // He walks right up to their windows, so on foot they are whole people too.
  const seats = seatFamily(f3.rig, f3.mat, GeoBuilder.leafFine && !empty);
  seats.feel('tense', 'afraid');
  f3.rideLife = seats.ride;
  seats.survivors.forEach((s, i) => (s.visible = i < f3.survivors));
  if (f3.world.level.alone) for (const o of [...seats.kids, ...seats.survivors]) o.visible = false;
  seats.all[0]!.visible = false;
  // Still in the parking at home: the family is on foot, nobody in the seats yet.
  if (empty) {
    for (const c of [...seats.all, seats.load]) c.visible = false;
    // Behind the building: the government staff bay where Colonel Rathod left his SUV.
    f3.rig.add(govtSign());
  }
  f3.rig.rotation.y = ry;
  f3.rig.position.set(x, 0, z);
  f3.scene.add(f3.rig);
  if (stays || empty) f3.rideLife = null;
  if (stays) return;
  f3.ride?.dispose();
  f3.ride = new ParkedCar(f3.rig, f3.mat, f3.paint ?? '#5f6a4c', f3.world.level.width, (f3.scene.fog as THREE.Fog).color);
  f3.rideSeats = seats.all;
  f3.rideHome = empty;
  f3.rig.add(f3.hazards, f3.headlights);
}

/** One blocker: shelves, walls, cars and the rest, by kind. */
export function buildShelf(f3: Foot3D, b: GeoBuilder, g: GeoBuilder, cx: number, cz: number, hw: number, hh: number, kind: number, sx: number, sy: number): void {
  const seed = Math.abs(Math.floor(sx * 7 + sy * 13));
  if (kind === 38) {
    childBed(b, cx, cz);
    return;
  }
  if (kind === 17) {
    f3.stairs?.flight(b, f3.stairs.flights.findIndex(([y0, y1]) => sy > y0 && sy < y1), cx, hw);
    return;
  }
  if (placeProp(kit(f3, b, g), cx, cz, hw, hh, kind, seed)) return;
  const made = footProp(kit(f3, b, g), cx, cz, hw, hh, kind, seed);
  if (made) {
    if (typeof made !== 'boolean') f3.lampAt = made;
    if (kind === 11) f3.genAt = [cx - hw * 0.4 + 0.255, cz + hh + 0.005];
    return;
  }
  if (kind === 3) {
    // A painted wall. Those that run along x stand 2 cm taller, so where two cross their tops aren't coplanar.
    paintedWall(b, PAINTS[f3.world.level.layout] ?? PAINTS.apartment!, hw * 2, hw > hh ? 2.62 : 2.6, hh * 2, cx, cz);
  } else if (kind === 4 && f3.world.shelves.find((s) => s.x === sx && s.y === sy)?.is === 'taxi') {
    b.addBuilt(openTaxi(), new THREE.Matrix4().makeTranslation(cx, 0, cz));
  } else if (kind === 4) {
    const cols = ['#c0392b', '#e8e4d8', '#2c6fb0', '#3d3f44', '#d98e04', '#6a7a5a'];
    car(b, cx, cz, cols[seed % cols.length]!, seed % 2 ? 1 : -1, false, hh * 2 - 0.1, null, seed % 3 === 0 ? 'hatch' : 'sedan');
  } else if (kind === 5) {
    // Fuel dispenser island: kerb, bollards, two pumps with dark displays, hoses.
    dispenserIsland(b, cx, cz, hw, hh);
  } else if (kind === 7) {
    // A canvas tent. In the camp the rows face the lane and the two big ones at the back face the
    // gate: the mess tent open-sided on poles, the medical tent white with a green cross.
    const lv = f3.world.level;
    const camp = lv.layout === 'camp';
    const back = camp && Math.abs(sy - CAMP_BACK_TENT_Y(lv.depth)) < 0.5;
    const ry = camp && !back ? (cx < 0 ? Math.PI / 2 : -Math.PI / 2) : 0;
    const style: TentStyle = back ? (cx < 0 ? 'mess' : 'medical') : camp && seed % 2 ? 'relief' : 'army';
    const turned = Math.abs(ry) > 0.1;
    campTent(b, cx, cz, (turned ? hh : hw) * 2, (turned ? hw : hh) * 2, ry, style, seed);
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
    for (let z = cz - hh + 0.4; z <= cz + hh - 0.3; z += 0.8) twoWheeler(b, rng, cx, z, Math.PI / 2 + (sx > f3.world.level.width / 2 ? Math.PI : 0), 0.1);
  } else if (kind === 21) {
    // Raj's SUV, nose to the gate, waiting.
    parkedRig(f3, b, cx, cz, 0, true);
  } else if (kind === 10) {
    // An army truck along the length: cab, canvas-covered bed, proper wheels.
    armyTruck(b, cx, cz, hh * 2, seed, hw);
  } else if (kind === 12) {
    divider(b, cx, cz, hw, hh * 2, seed);
  } else if (kind === 22) {
    standPerson(f3, cx, cz, seed);
  } else if (kind === 23) {
    // In the motor pool: the family's SUV, Tanvi and Lara sitting in it.
    parkedRig(f3, b, cx, cz, 0, false);
  } else if (kind === 25) {
    // A Konkan fishing canoe drawn up on the sand, keeled over a little, an oar across it.
    const rng = new Rng(seed * 31 + 7);
    const side = seed % 2 ? 1 : -1;
    // The hull lies to one side of its spot, the float to the other.
    const hull = cx - side * 0.55;
    addBoat(b, rng, { ...konkanLook(rng, false), kind: 'canoe', len: hh * 2 - 0.2, reach: 1.68 }, hull, 0, cz, side > 0 ? 0 : Math.PI, side * -0.06);
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), '#a07a4a', hull + 0.05, 0.62, cz + 0.3, Math.PI / 2, 0.25, 0);
    b.rbox(0.16, 0.03, 0.42, hull + 0.05 + Math.sin(0.25) * 1.1, 0.62, cz + 0.3 + Math.cos(0.25) * 1.1, '#a07a4a', 0.012, 1, 0, 0.25, 0);
  } else if (kind === 28) {
    // A palm on the coast, a tree up in the hills.
    const coast = f3.world.level.look === 'villa' || (f3.world.level.layout === 'shore' && f3.world.level.shore !== 'river');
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
  } else if (kind === 31) {
    // A state transport bus, red and cream, stalled with its door open.
    stBus(b, cx, cz, hh * 2, seed);
    const to = BUS_BOARDS[seed % BUS_BOARDS.length]!;
    f3.signs.push({ title: to, bg: '#17181a', fg: '#ffb63a', w: 1.7, h: 0.27, x: cx, y: 2.93, z: cz + hh + 0.045 });
    for (const s of [-1, 1]) f3.signs.push({ title: 'STATE TRANSPORT', bg: '#ece0c0', fg: '#8a1f18', w: 2.2, h: 0.17, x: cx + s * 1.272, y: 1.62, z: cz - 0.6, ry: (s * Math.PI) / 2 });
  } else if (kind === 33) {
    // A weathered rock, with a smaller one leaning on it.
    const r = Math.max(hw, hh) * 1.05;
    b.rock(r, cx, r * 0.18, cz, seed % 2 ? '#6a6660' : '#5e5a54', 0.68, seed, seed);
    b.rock(r * 0.45, cx + hw * 0.9, r * 0.08, cz + hh * 0.6, seed % 2 ? '#5e5a54' : '#6a6660', 0.6, seed + 9);
  } else if (kind === 35) {
    // Water: drawn with the ground.
  }
}

/**
 * Indoors seen over Raj's shoulder the room needs a lid: a ceiling at the top of the walls with
 * a fascia closing the gap down to the lower walls, a fitting at every light (tubes in the mall
 * and stairwell, warm shades at home), ceiling tiles and a duct in the mall, and slow ceiling
 * fans at home. The top view looks down through it, so it is only shown in third person.
 */
export function buildCeiling(f3: Foot3D, layout: string | null, W: number, D: number, lights: ReadonlyArray<[number, number, string, number]>): void {
  for (const m of [f3.ceiling, f3.ceilGlow]) {
    if (!m) continue;
    f3.scene.remove(m);
    m.geometry.dispose();
  }
  for (const f of f3.fans) {
    f3.scene.remove(f);
    for (const c of f.children) (c as THREE.Mesh).geometry.dispose();
  }
  f3.fans.length = 0;
  f3.ceiling = f3.ceilGlow = null;
  if (f3.world.level.layout === 'pump') {
    const b = new GeoBuilder();
    const g = new GeoBuilder();
    pumpCanopy(b, g, [[-6, -11], [6, -11]]);
    f3.ceiling = new THREE.Mesh(b.build(), f3.levelMat);
    f3.ceilGlow = new THREE.Mesh(g.build(), f3.glowMat);
    f3.scene.add(f3.ceiling, f3.ceilGlow);
    return;
  }
  const place = PLACES[f3.world.level.layout];
  if (place) {
    const b = new GeoBuilder();
    const g = new GeoBuilder();
    place.lid(placeKit(f3, b, g), W, D);
    f3.ceiling = new THREE.Mesh(b.build(), f3.levelMat);
    f3.ceiling.receiveShadow = true;
    f3.ceilGlow = new THREE.Mesh(g.build(), f3.glowMat);
    f3.scene.add(f3.ceiling, f3.ceilGlow);
    return;
  }
  if (!layout) return;
  const mall = layout === 'mall';
  const top = mall ? 4.02 : 3.75;
  const b = new GeoBuilder();
  const g = new GeoBuilder();
  const plaster = mall ? '#23262b' : layout === 'flat' ? '#45433d' : layout === 'stairwell' ? '#3a3c38' : '#32343a';
  // Unlit: the lamps hang just under it, so shaded it would be black but for a spot round each.
  // (In pieces where there are stairs, so that it goes down with them.)
  const along = f3.stairs ? f3.stairs.pieces(-0.3, D + 0.3) : [[-0.3, D + 0.3] as const];
  for (const [y0, y1] of along) g.box(W + 0.8, 0.06, y1 - y0, 0, top + 0.03, -(y0 + y1) / 2, plaster);
  // The walls carried on up to the ceiling, all round and over the rooms' own walls and doorways.
  const paint = PAINTS[f3.world.level.layout];
  if (paint) {
    const [side, back] = layout === 'apartment' ? [3.4, 2.2] : layout === 'flat' ? [3, 3] : [3.2, 3.2];
    const thick = layout === 'apartment' ? 0.4 : 0.3;
    const cuts = [along[0]![0], ...along.map(([, y1]) => y1)];
    for (const sx of [-1, 1]) coverWall(b, paint.wall, thick, D + 0.6, sx * (W / 2 + thick / 2), -D / 2, side, top, 'foot', cuts);
    if (layout === 'apartment') {
      for (const sx of [-1, 1]) coverWall(b, paint.wall, W / 2 - 2, 0.3, sx * (W / 4 + 1), -D - 0.15, back, top, 'foot');
      coverWall(b, paint.wall, 4, 0.3, 0, -D - 0.15, LOT.lintel, top, 'ends');
    } else coverWall(b, paint.wall, W + 0.6, 0.3, 0, -D - 0.15, back, top, 'foot');
    for (const sh of f3.world.shelves) if (sh.kind === 3) coverWall(b, paint.wall, sh.hw * 2, sh.hh * 2, sh.x - W / 2, -sh.y, sh.hw > sh.hh ? 2.62 : 2.6, top, 'foot', f3.stairs && sh.hh > sh.hw ? [sh.y - sh.hh, sh.y + sh.hh] : undefined);
    // Over the openings between them: [middle x, y, half width, height of the opening].
    const gaps: Array<[number, number, number, number]> = layout === 'flat' ? [[0, 6, 0.9, 2.3], [0, 14.2, 1, 2.3]]
      : layout === 'stairwell' ? stairFlights(D).map(([y]) => [0, y + 0.15, 1.6, 2.7] as [number, number, number, number])
      : [[0, 11, 3, 3.38]];
    for (const [x, y, half, h] of gaps) coverWall(b, paint.wall, half * 2, 0.3, x, -y, h, top, 'ends');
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
    if (cool && layout === 'apartment') continue; // (Hung lower, with the parking.)
    if (cool) {
      // A batten with its tube.
      b.box(1.3, 0.06, 0.16, x, top - 0.04, -y, '#cfd2d6');
      g.box(1.2, 0.05, 0.06, x, top - 0.09, -y, '#f4f8ff');
    } else {
      // A warm shade hanging on a short drop.
      b.box(0.02, 0.4, 0.02, x, top - 0.2, -y, '#2a2a2e');
      b.surface = Surf.None;
      b.lathe([[0.26, -0.1], [0.12, 0.1], [0.02, 0.11]], x, top - 0.48, -y, '#e8c890', 1, 20);
      b.surface = Surf.Generic;
      // (Lit from within: its lining and the bulb.)
      g.lathe([[0.255, -0.1], [0.115, 0.098], [0.02, 0.1]], x, top - 0.48, -y, '#ffe9b8', 1, 20, true);
      g.add(new THREE.SphereGeometry(0.08, 12, 8), '#ffffff', x, top - 0.5, -y);
    }
  }
  buildExitLid(f3.world.level.layout, { b, glow: g, sign: (q) => void f3.signs.push(q) }, W, f3.annex, top);
  f3.ceiling = new THREE.Mesh(lowered(f3, b.build()), f3.levelMat);
  f3.ceiling.receiveShadow = true;
  f3.ceilGlow = new THREE.Mesh(lowered(f3, g.build()), f3.glowMat);
  f3.scene.add(f3.ceiling, f3.ceilGlow);
  if (layout === 'apartment' || layout === 'flat') {
    const spots: Array<[number, number]> = layout === 'flat' ? [[0.4, 4.2], [-1.2, 9.6]] : [[3, 8.4]];
    for (const [x, y] of spots) {
      const fan = new THREE.Group();
      const fb = new GeoBuilder();
      fb.lathe([[0.02, 0], [0.07, 0], [0.06, -0.07], [0.02, -0.1]].reverse() as Array<[number, number]>, 0, 0, 0, '#8a7e6a', 1, 14);
      fb.cylinder(0.013, 0.3, 0, -0.15, 0, '#8a7e6a', 8);
      fb.lathe([[0.001, 0.07], [0.06, 0.06], [0.11, 0.02], [0.11, -0.03], [0.05, -0.07], [0.001, -0.075]], 0, -0.33, 0, '#8a7e6a', 1, 18);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        fb.box(0.6, 0.012, 0.11, Math.cos(a) * 0.38, -0.34, Math.sin(a) * 0.38, '#7a6a52', 0, -a, 0.06);
      }
      // No shadow: two more passes for a blur nobody would see turning.
      const fm = new THREE.Mesh(fb.build(), f3.levelMat);
      fan.add(fm);
      fan.position.set(x, top, -y);
      f3.scene.add(fan);
      f3.fans.push(fan);
    }
  }
}

/**
 * Light shafts: a dusty cone under each ceiling fitting, and in Raj's flat the police lights'
 * red and blue pouring up through the two windows. Each follows its light's level.
 */
export function buildShafts(f3: Foot3D, layout: string | null, W: number, lights: ReadonlyArray<[number, number, string, number]>): void {
  if (f3.shafts) {
    f3.scene.remove(f3.shafts.mesh);
    f3.shafts.dispose();
    f3.shafts = null;
  }
  if (!layout) return;
  const top = layout === 'mall' ? 4.02 : (PLACES[f3.world.level.layout]?.top ?? 3.75);
  const list: ShaftSpec[] = [];
  lights.forEach(([x, y, col, i], k) => {
    if (i <= 0 || y < 0 || y > f3.world.level.depth) return;
    if (layout === 'flat' && col === '#8fb4ff') return; // the TV's glow is low down, not a beam
    const cool = col === '#dfe6ff' || col === '#e8f0ff' || col === '#f4f8ff';
    if (cool) {
      // Under a batten: long along the tube (x), narrow across it.
      const s = lampShaft(x, -y, layout === 'apartment' ? 3.18 : top - 0.1, col, k, 0, layout === 'mall' ? 1 : 0.8);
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
  if (f3.stairs) for (const s of list) for (const p of [s.from, s.to]) p.y -= f3.stairs.down(-p.z);
  f3.shafts = new LightShafts(list);
  f3.scene.add(f3.shafts.mesh);
}

/** Geometry built on the flat, let down onto the stairs if the level has any. */
export function lowered(f3: Foot3D, g: THREE.BufferGeometry): THREE.BufferGeometry {
  return f3.stairs ? f3.stairs.lower(g) : g;
}
