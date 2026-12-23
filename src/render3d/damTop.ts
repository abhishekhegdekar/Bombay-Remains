import * as THREE from 'three';
import type { SignReq } from './checkpoints';
import type { Annex } from './footExits';
import type { PropKit } from './footProps';
import type { Place } from './footPlaces3d';
import type { GeoBuilder } from './geo';
import { noiseGround } from './groundSheet';
import { DAM } from '../systems/footPlaces';
import { armyTruck, car } from './props';
import { Surf } from './surfaces';

/**
 * The road along the top of the dam (footPlaces.ts has its plan): the parapets, the open bridge over the
 * flood gates with its railings, the hoists, the lamps and the gate house. The country round it, the
 * lake and the dam's own stone are damSite.ts.
 */

const STONE = ['#a19b8b', '#958f7f', '#a8a292'];

/** The parapets either side, from `z0` to `z1`: dressed stone with a coping, or a railing over the gates. */
function edge(b: GeoBuilder, side: number, y0: number, y1: number, open: boolean): void {
  const x = side * (DAM.width / 2 + 0.17);
  const [len, z] = [y1 - y0, -(y0 + y1) / 2];
  if (!open) {
    b.surface = Surf.Rock;
    b.box(0.34, 0.9, len, x, 0.45, z, STONE[0]!);
    b.surface = Surf.Concrete;
    b.box(0.46, 0.12, len, x, 0.96, z, STONE[2]!);
    // A block standing up every few metres, as on every old dam.
    for (let y = y0 + 2; y < y1 - 0.5; y += 4) b.rbox(0.5, 1.22, 0.62, x, 0.61, -y, STONE[1]!, 0.03, 1);
    return;
  }
  b.surface = Surf.None;
  for (let y = y0; y <= y1 + 0.01; y += 1.9) {
    b.box(0.08, 1.06, 0.08, x, 0.53, -y, '#d9b13a');
    b.box(0.2, 0.05, 0.2, x, 0.025, -y, '#6a675e');
  }
  for (const [h, r] of [[1.05, 0.04], [0.7, 0.024], [0.36, 0.024]] as const) b.tube([[x, h, -y0], [x, h, -y1]], r, h > 1 ? '#e2bd48' : '#d9b13a', 0, 6);
  b.surface = Surf.Concrete;
  b.box(0.34, 0.16, len, x, 0.08, z, STONE[1]!);
}

type TopKit = Pick<Parameters<Place['ground']>[0], 'b' | 'glow' | 'sign' | 'sheet' | 'park'>;

/** All of it as it stands when Raj has gone, for a cut scene or a story scene shot up there. */
export function damCrest(b: GeoBuilder, glow: GeoBuilder): SignReq[] {
  const signs: SignReq[] = [];
  const sign = (q: SignReq): void => void signs.push(q);
  const sheet: TopKit['sheet'] = (w, d, palette, worn, x, z, y = 0) => {
    const g = noiseGround(w, d, palette, worn);
    b.addBuilt(g, new THREE.Matrix4().makeTranslation(x, 0.02 + y, z));
    g.dispose();
  };
  ground({ b, glow, sign, sheet, park: () => {} }, DAM.width, DAM.depth);
  const ox = -DAM.width / 2;
  const { house } = DAM;
  DAM.gates.forEach((y, i) => hoist(b, glow, DAM.width / 2 - 0.75, -y - 1.7, 0.6, 0.95, i));
  for (let i = 0; i < 6; i++) damLamp(b, (i % 2 ? 1 : -1) * (DAM.width / 2 - 0.3), -8 - i * 16);
  gateHouse({ b, glow, sign }, ox + house.x, -house.y, house.hw, house.hh);
  armyTruck(b, ox + 2.2, -41.5, 6.4, 1);
  car(b, ox + 7.4, -22.6, '#5a6048');
  car(b, ox + 2.5, -57.2, '#1e1e20', -1, true);
  b.surface = Surf.Generic;
  return signs;
}

function ground(k: TopKit, W: number, D: number): Annex {
  const { b, glow: g } = k;
  const [b0, b1] = DAM.bridge;
  // Old tar, patched and worn down to the stone along the edges.
  b.surface = Surf.Asphalt;
  k.sheet(W, D + 1, ['#6b6a68', '#737270', '#62615f'], '#8a857a', 0, -D / 2);
  b.surface = Surf.Concrete;
  for (const s of [-1, 1]) b.box(0.9, 0.05, D, s * (W / 2 - 0.45), 0.015, -D / 2, STONE[1]!);
  b.surface = 0;
  for (let y = 3; y < D - 8; y += 4.4) if (Math.sin(y * 12.9) > -0.55) b.box(0.14, 0.01, 2, 0, 0.012, -y, '#d9d3bf');
  for (const y of [b0, b1]) {
    // The joints where the bridge over the gates begins and ends.
    b.surface = Surf.None;
    b.box(W, 0.02, 0.26, 0, 0.015, -y, '#3c3e40');
    for (let i = 0; i < 20; i++) b.box(0.05, 0.022, 0.26, -W / 2 + 0.25 + i * 0.5, 0.017, -y, '#8a8f92');
  }
  for (const s of [-1, 1]) {
    edge(b, s, -1.2, b0, false);
    edge(b, s, b0, b1, true);
    edge(b, s, b1, D, false);
  }
  // Where the road comes to it: two stone posts with the board, and the turn of the road the SUV stands in.
  b.surface = Surf.Asphalt;
  k.sheet(46, 9, ['#5c5a57', '#646260', '#545250'], '#8a7a5c', -8, 5.4, -0.02);
  b.surface = Surf.Rock;
  for (const s of [-1, 1]) {
    b.rbox(0.9, 2.5, 0.9, s * (W / 2 + 0.3), 1.25, 0.9, STONE[0]!, 0.04, 1);
    b.rbox(1.1, 0.18, 1.1, s * (W / 2 + 0.3), 2.56, 0.9, STONE[2]!, 0.03, 1);
  }
  b.surface = 0;
  k.sign({ title: 'VAITARNA DAM', sub: 'Heavy vehicles one at a time. No halting.', bg: '#2f5a86', fg: '#f2ecdc', w: 3, h: 0.9, x: -W / 2 - 2.4, y: 2.1, z: 0.6 });
  b.surface = Surf.None;
  for (const x of [-W / 2 - 3.6, -W / 2 - 1.2]) b.cylinder(0.05, 2.6, x, 1.3, 0.5, '#8d9298', 8);
  k.park(-3.4, 5.2, Math.PI / 2);
  // The far end: an iron gate across the road, chained.
  b.surface = Surf.Rock;
  for (const s of [-1, 1]) b.rbox(0.9, 2.5, 0.9, s * (W / 2 + 0.1), 1.25, -D - 0.6, STONE[0]!, 0.04, 1);
  b.surface = Surf.None;
  for (const s of [-1, 1]) {
    for (const h of [0.3, 1.1, 1.95]) b.box(W / 2 - 0.6, 0.06, 0.05, s * (W / 4 - 0.05), h, -D - 0.5, '#3f5a50');
    for (let i = 0; i < 12; i++) b.box(0.035, 2, 0.035, s * (0.2 + i * 0.4), 1.1, -D - 0.5, '#48655a');
  }
  b.add(new THREE.TorusGeometry(0.16, 0.03, 6, 14), '#7d8288', 0, 1.1, -D - 0.42, 0.3, 0, 0);
  siren(b, g);
  b.surface = Surf.Generic;
  return { x0: -W / 2 - 22, x1: W / 2 + 6, z0: 0, z1: 9.6, door: [-W / 2, W / 2] };
}

/** The flood siren: a mast by the wall with four horns on it, over the case it is worked from. */
function siren(b: GeoBuilder, g: GeoBuilder): void {
  const [x, z] = [DAM.siren[0] - DAM.width / 2 + 1, -DAM.siren[1] - 0.6];
  b.surface = Surf.None;
  b.cylinder(0.075, 5.4, x, 2.7, z, '#8d9298', 10, 0.055);
  b.cylinder(0.24, 0.08, x, 0.04, z, '#5a5e64', 12);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.4;
    const horn = new THREE.CylinderGeometry(0.34, 0.07, 0.7, 14, 1, true).rotateX(Math.PI / 2).rotateY(a);
    b.add(horn, '#c8452e', x + Math.sin(a) * 0.45, 5.2, z + Math.cos(a) * 0.45);
    b.add(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 10).rotateX(Math.PI / 2).rotateY(a), '#33373c', x + Math.sin(a) * 0.1, 5.2, z + Math.cos(a) * 0.1);
  }
  b.box(0.32, 0.42, 0.16, x - 0.1, 1.3, z, '#c8452e');
  g.ellipsoid(0.03, 0.03, 0.03, x - 0.1, 1.42, z + 0.09, '#ffb84a', 8);
}

/** The hoist over a gate: a steel frame with the drum, the big toothed wheel and two chains going down through the road. */
export function hoist(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, hw: number, hh: number, n: number): void {
  const paint = '#5f7d86';
  const h = 2.5;
  b.surface = Surf.None;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box(0.13, h, 0.13, x + sx * (hw - 0.08), h / 2, z + sz * (hh - 0.08), paint);
    b.box(0.26, 0.04, 0.26, x + sx * (hw - 0.08), 0.02, z + sz * (hh - 0.08), '#3f4a50');
  }
  for (const sz of [-1, 1]) {
    b.box(hw * 2, 0.16, 0.1, x, h, z + sz * (hh - 0.08), paint);
    b.box(hw * 2.2, 0.07, 0.07, x, 1.2, z + sz * (hh - 0.08), paint, 0, 0, 0.9);
  }
  for (const sx of [-1, 1]) b.box(0.1, 0.16, hh * 2, x + sx * (hw - 0.08), h, z, paint);
  b.box(hw * 2 + 0.1, 0.05, hh * 2 + 0.1, x, h + 0.1, z, '#7a5a42');
  // The drum on its shaft, wound with chain, and the wheel that turns it.
  b.add(new THREE.CylinderGeometry(0.24, 0.24, hh * 1.5, 16).rotateX(Math.PI / 2), '#3a3f44', x, 1.75, z);
  for (let k = 0; k < 9; k++) b.add(new THREE.TorusGeometry(0.255, 0.03, 5, 14), '#6d7278', x, 1.75, z - hh * 0.62 + k * hh * 0.155);
  b.add(new THREE.CylinderGeometry(0.52, 0.52, 0.09, 26).rotateX(Math.PI / 2), '#c98a2c', x, 1.75, z - hh * 0.86);
  for (let k = 0; k < 18; k++) b.box(0.09, 0.07, 0.09, x + Math.cos((k * Math.PI) / 9) * 0.55, 1.75 + Math.sin((k * Math.PI) / 9) * 0.55, z - hh * 0.86, '#c98a2c', 0, 0, (k * Math.PI) / 9);
  for (const dz of [-0.4, 0.4]) for (let y = 0.05; y < 1.5; y += 0.14) b.add(new THREE.TorusGeometry(0.045, 0.014, 5, 8), '#4a4f55', x + 0.24, y, z + dz, 0, Math.round(y / 0.14) % 2 ? Math.PI / 2 : 0, 0);
  // Its number, on a plate: two bars for two.
  b.box(0.42, 0.42, 0.03, x - 0.1, 2.16, z + hh + 0.02, '#f0ead8');
  for (let k = 0; k <= n; k++) b.box(0.05, 0.28, 0.034, x - 0.1 + (k - n / 2) * 0.11, 2.16, z + hh + 0.022, '#1d2a38');
  glow.ellipsoid(0.04, 0.04, 0.04, x - hw + 0.02, 2.3, z + hh - 0.08, '#ff5a3a', 8);
}

/** A cast-iron lamp on the parapet. */
export function damLamp(b: GeoBuilder, x: number, z: number): void {
  b.surface = Surf.None;
  const s = x > 0 ? -1 : 1;
  b.cylinder(0.12, 0.34, x, 0.17, z, '#2f3a3a', 10, 0.08);
  b.cylinder(0.045, 3.3, x, 1.9, z, '#36423f', 8, 0.035);
  b.tube([[x, 3.4, z], [x + s * 0.1, 3.72, z], [x + s * 0.5, 3.78, z]], 0.028, '#36423f', 0.3, 7);
  b.add(new THREE.CylinderGeometry(0.06, 0.2, 0.18, 12, 1, true), '#36423f', x + s * 0.52, 3.7, z);
  b.ellipsoid(0.09, 0.11, 0.09, x + s * 0.52, 3.6, z, '#e8e4d2', 10);
}

/** The gate house: whitewashed stone under red tiles, a window with its lamp, the keeper's chair by the door. */
export function gateHouse(k: Pick<PropKit, 'b' | 'glow' | 'sign'>, x: number, z: number, hw: number, hh: number): void {
  const { b, glow: g } = k;
  const h = 2.9;
  b.surface = Surf.Plaster;
  b.box(hw * 2, h, hh * 2, x, h / 2, z, '#e3dcc8');
  b.surface = Surf.Rock;
  b.box(hw * 2 + 0.1, 0.55, hh * 2 + 0.1, x, 0.27, z, STONE[1]!);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 6; i++) b.box(0.34, 0.3, 0.34, x + sx * (hw - 0.12), 0.72 + i * 0.4, z + sz * (hh - 0.12), STONE[i % 3]!);
  // The roof, four slopes over deep eaves.
  b.surface = Surf.None;
  const roof = new THREE.CylinderGeometry(0.25, 1, 1.5, 4, 5).rotateY(Math.PI / 4).scale((hw + 0.6) * 1.414, 1, (hh + 0.6) * 1.414);
  b.add(roof, '#9c4f38', x, h + 0.72, z);
  b.box(hw * 2 + 1.2, 0.07, hh * 2 + 1.2, x, h, z, '#6a4630');
  // Its front looks back along the dam: a green door, a barred window with the lamp lit behind it.
  const f = z + hh;
  b.surface = Surf.Wood;
  b.box(1.12, 2.16, 0.1, x + hw * 0.42, 1.08, f + 0.02, '#efe8d2');
  b.box(0.94, 2.02, 0.06, x + hw * 0.42, 1.03, f + 0.06, '#3f6a52');
  for (const y of [0.55, 1.4]) b.box(0.7, 0.62, 0.02, x + hw * 0.42, y, f + 0.1, '#345a45');
  b.box(1.3, 1.1, 0.08, x - hw * 0.45, 1.6, f + 0.02, '#efe8d2');
  g.box(1.1, 0.9, 0.02, x - hw * 0.45, 1.6, f + 0.055, '#e8b866');
  b.surface = Surf.None;
  for (let i = -3; i <= 3; i++) b.box(0.03, 0.92, 0.03, x - hw * 0.45 + i * 0.15, 1.6, f + 0.085, '#33413c');
  b.surface = Surf.Wood;
  b.box(0.5, 0.05, 0.46, x - hw * 0.45, 0.46, f + 0.5, '#7a5538');
  b.box(0.5, 0.6, 0.05, x - hw * 0.45, 0.78, f + 0.28, '#7a5538');
  for (const dx of [-0.21, 0.21]) for (const dz of [0.3, 0.7]) b.box(0.05, 0.46, 0.05, x - hw * 0.45 + dx, 0.23, f + dz, '#6a4630');
  k.sign({ title: 'GATE HOUSE', sub: 'Siren before gates. Always.', bg: '#e8e0c8', fg: '#7a2a20', w: 1.7, h: 0.42, x: x - 0.1, y: 2.52, z: f + 0.06 });
  b.surface = Surf.Generic;
}

/** Cement on a pallet under a sheet: work nobody came back to. */
export function cementPallet(b: GeoBuilder, x: number, z: number, hw: number, hh: number, seed: number): void {
  b.surface = Surf.Wood;
  for (let i = 0; i < 5; i++) b.box(0.13, 0.03, hh * 2, x - hw + 0.08 + (i * (hw * 2 - 0.16)) / 4, 0.13, z, '#a5875e');
  for (const dz of [-1, 0, 1]) b.box(hw * 2, 0.1, 0.09, x, 0.06, z + dz * (hh - 0.06), '#8f7450');
  b.surface = Surf.Fabric;
  for (let y = 0; y < 4; y++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    if (y === 3 && (i + j + seed) % 3 === 0) continue;
    b.rbox(hw * 0.94, 0.16, hh * 0.94, x + (i - 0.5) * hw * 0.96, 0.23 + y * 0.165, z + (j - 0.5) * hh * 0.96, (i + j + y) % 2 ? '#b9b3a2' : '#aca694', 0.06, 2, 0, (((seed + i * 3 + j + y) % 5) - 2) * 0.03, 0);
  }
  b.surface = Surf.Generic;
}

export const DAM_PLACE: Place = {
  indoor: false,
  air: '#b4cadc',
  fog: [90, 1900],
  wide: true,
  lampY: 3.6,
  top: 6,
  lamps: () => [],
  ground,
  lid: () => {},
};
