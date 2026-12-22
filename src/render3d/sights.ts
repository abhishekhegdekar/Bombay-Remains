import * as THREE from 'three';
import { CHUNK_M, addHalo, lampSeed, type SightHook, type SightKit } from './city';
import { Surf } from './surfaces';
import type { Sight } from '../data/beats';

/**
 * Real places on the Story drives, built into the road's own blocks: the Vashi bridge over Thane
 * Creek with the Harbour line beside it, the Savitri bridge at Mahad and the Kali bridge at Karwar
 * (each next to the old bridge that fell), green highway gantries with the real place names, the
 * welcome arch at the Goa border, a white Goan church, and the railway over the road in Kasara Ghat.
 * Shapes are drawn from what the places look like; everything is built here, nothing downloaded.
 */

type Cell = [number, number, number, number];

const M = CHUNK_M;

/** A street lamp on a bridge parapet or a pole: post, arm, head, glow and a pool on the road. */
function lamp(k: SightKit, x: number, z: number, side: number, h = 7.5, reach = 1.6): void {
  const { b, glow } = k;
  b.cylinder(0.09, h, x, h / 2, z, '#5d6266', 8, 0.07);
  b.box(reach, 0.08, 0.08, x - side * reach / 2, h - 0.1, z, '#5d6266');
  b.box(0.5, 0.14, 0.24, x - side * reach, h - 0.2, z, '#3d4246');
  // Head, halo and pool fail together where the power is going (lamps.ts).
  const ls = lampSeed(x * 7.1 + z * 3.3, side);
  glow.sway = ls;
  glow.box(0.42, 0.04, 0.18, x - side * reach, h - 0.28, z, '#ffd9a0');
  glow.sway = 0;
  if (k.night) {
    k.pools.push(x - side * (reach + 1), z, 3.4, 1 + ls);
    addHalo(x - side * reach, h - 0.35, z, 0.7, 0xffcf8a, ls);
  }
}

/** A board from the sign atlas, facing the driver (+z), on a dark back plate. */
function board(k: SightKit, cell: Cell | undefined, w: number, h: number, x: number, y: number, z: number): void {
  k.b.box(w + 0.2, h + 0.2, 0.12, x, y, z - 0.08, '#3a3f44');
  if (cell) k.signs.addAtlas(new THREE.PlaneGeometry(w, h), cell, x, y, z);
  else k.b.box(w, h, 0.04, x, y, z, '#1d6b3a');
}

/** The water under the bridges sits this far below the road (the ground plane drops with it). */
export const RIVER_Y = -4.6;
const W = RIVER_Y;

/** One side of the bridge deck: kerb, footway, a concrete parapet with a rail, the deck's edge below. */
function deckEdge(k: SightKit, side: number, part: number, last: boolean): void {
  const { b, half } = k;
  for (let z = 0; z < M; z++) b.box(0.35, 0.22, 1, side * (half + 0.175), 0.11, -z - 0.5, z % 2 ? '#1c1c1f' : '#e8e4d8');
  b.box(1.1, 0.25, M, side * (half + 0.9), 0.12, -M / 2, '#a49d90');
  // Parapet: a crash barrier, monsoon-stained at the foot, a steel rail along the top.
  b.box(0.45, 1.0, M, side * (half + 1.68), 0.5, -M / 2, '#b9b2a4');
  b.box(0.47, 0.3, M, side * (half + 1.68), 0.15, -M / 2, '#8e887c');
  b.box(0.08, 0.08, M, side * (half + 1.68), 1.25, -M / 2, '#7d8386');
  for (let z = 1; z < M; z += 2) b.box(0.06, 0.25, 0.06, side * (half + 1.68), 1.12, -z, '#7d8386');
  // Deck edge: a cantilevered slab with a drip line, drain spouts dribbling down the girder face.
  b.box(0.6, 0.45, M, side * (half + 2.15), -0.12, -M / 2, '#a59f93');
  b.box(0.4, 1.7, M, side * (half + 1.9), -1.2, -M / 2, '#8d877c');
  for (const dz of [5, 17]) {
    b.box(0.12, 0.12, 0.5, side * (half + 2.5), -0.35, -dz, '#5d6266');
    b.box(0.03, 1.4, 0.2, side * (half + 2.13), -1.2, -dz - 0.1, '#6a6458');
  }
  // Expansion joint at the start of each span, and a lamp on each parapet.
  b.box(2 * half + 3.4, 0.03, 0.25, 0, 0.012, -0.2, '#4a4844');
  lamp(k, side * (half + 1.68), -(part % 2 ? 4 : 16), side);
  void last;
}

/** The bridges: Vashi over Thane Creek, the Savitri at Mahad, the Kali at Karwar. */
function bridge(kind: 'vashi' | 'savitri' | 'kali', part: number, count: number, cell: Cell | undefined): SightHook {
  return {
    bare: true,
    build(k) {
      const { b, half, rng } = k;
      const sea = kind === 'vashi' ? '#4b5d58' : kind === 'savitri' ? '#6e5c40' : '#3f6272';
      const first = part === 0;
      const last = part === count - 1;
      // Water both sides out to the far banks, well below the deck.
      k.water(-(half + 160), half + 160, W, sea);
      // The deck slab under the road, and the girders beneath it.
      b.box(2 * half + 4.4, 0.6, M, 0, -0.32, -M / 2, '#9a9488');
      for (const gx of [-0.6, 0, 0.6]) b.box(1.0, 1.6, M, gx * half * 1.3, -1.4, -M / 2, '#86807a');
      deckEdge(k, -1, part, last);
      deckEdge(k, 1, part, last);
      // A pier under the middle of each span: wall pier with a cap and pointed cutwaters.
      if (!first && !last) {
        const pz = -M / 2;
        b.box(2 * half + 2.6, 0.7, 2.6, 0, -2.25, pz, '#9e988c');
        b.box(2 * half - 0.6, -W - 2.2, 1.8, 0, (W - 2.2) / 2 - 0.1, pz, '#8a8478');
        for (const s of [-1, 1]) b.cylinder(0.9, -W - 2.2, s * (half - 0.3), (W - 2.2) / 2 - 0.1, pz, '#8a8478', 8);
        // Silt and a tide line on the pier, flood debris caught against it.
        b.box(2 * half - 0.5, 0.5, 1.85, 0, W + 0.6, pz, '#5e574a');
        if (rng.chance(0.5)) b.box(2.4, 0.3, 0.8, rng.range(-half, half), W + 0.1, pz + 1.3, '#6b5a3c', 0, rng.range(-0.5, 0.5), 0);
      }
      // Banks: the abutment and its embankment where the bridge meets the land.
      if (first || last) {
        const zz = first ? -3 : -M + 3;
        b.box(2 * half + 5, -W + 0.2, 6, 0, W / 2 - 0.2, zz, '#8a8478');
        for (const s of [-1, 1]) {
          b.surface = Surf.Grass;
          b.box(150, -W, 9, s * (half + 77), W / 2, first ? -4.5 : -M + 4.5, '#6a7048');
          // Stone pitching down to the water, then the muddy shore.
          b.box(150, 0.5, 4, s * (half + 77), W * 0.5, first ? -10 : -M + 10, '#8f877a', first ? 0.9 : -0.9, 0, 0);
          b.box(150, 0.1, 3, s * (half + 77), W + 0.05, first ? -13 : -M + 13, '#6e604a');
        }
        b.surface = Surf.Generic;
      }
      // Banks far off either side: palms (the rivers) or mangroves (the creek).
      for (let i = 0; i < 9; i++) {
        const side = i % 2 ? 1 : -1;
        const x = side * rng.range(62, 110);
        const z = -rng.range(0, M);
        if (kind === 'vashi') b.blob(rng.range(2.5, 4.5), x, W + 0.6, z, i % 3 ? '#2f4a2e' : '#3a5634', 0.45);
        else {
          b.box(10, -W + 0.4, 10, x, W / 2, z, '#5f6a40');
          const h = rng.range(7, 11);
          b.cylinder(0.18, h, x, h / 2, z, '#6b5a44', 6, 0.14);
          for (let f = 0; f < 5; f++) b.box(2.4, 0.08, 0.6, x + Math.cos(f * 1.26) * 1.1, h, z + Math.sin(f * 1.26) * 1.1, '#3f7a3a', 0, -f * 1.26, -0.35);
        }
      }
      if (kind === 'vashi') {
        // The older road bridge alongside, a little lower, with cars left on it.
        const ox = -(half + 8);
        b.box(7.2, 0.7, M, ox, -0.6, -M / 2, '#9d968a');
        b.box(7.4, 1.4, M, ox, -1.6, -M / 2, '#6f6a60');
        for (let z = 0; z < M; z += 3) b.box(7.0, 0.02, 0.12, ox, -0.24, -z - 1, '#7f796e');
        for (const s of [-1, 1]) b.box(0.35, 0.9, M, ox + s * 3.5, 0.2, -M / 2, '#b3ac9e');
        if (!first && !last) for (const s of [-1, 1]) b.cylinder(0.75, -W - 2, ox + s * 2.2, (W - 2.3) / 2, -M / 2, '#8d877c', 10);
        if (part % 3 === 1) {
          b.box(1.8, 1.3, 4.2, ox - 1.5, 0.4, -9, '#c9c6bf', 0, 0.12, 0);
          b.box(1.7, 0.6, 2.2, ox - 1.5, 1.2, -9.3, '#2a3440', 0, 0.12, 0);
          b.box(1.9, 1.5, 4.5, ox + 1.6, 0.5, -19, '#2e4a6e', 0, -0.3, 0);
        }
        // The Harbour line's bridge: two tracks on girders, overhead wire masts, a stopped local.
        const rx = -(half + 19);
        b.box(9, 0.9, M, rx, 3.2, -M / 2, '#6d6a64');
        b.box(9.2, 1.4, M, rx, 2.2, -M / 2, '#5a5752');
        for (const pz of [4, 16]) b.box(2.2, 6 - W, 2.2, rx, (1.5 + W) / 2, -pz, '#7d776c');
        for (const tx of [-2, 2]) {
          b.box(2.4, 0.12, M, rx + tx, 3.7, -M / 2, '#5b4a3c');
          for (const s of [-0.72, 0.72]) b.box(0.08, 0.12, M, rx + tx + s, 3.82, -M / 2, '#9aa0a4');
        }
        for (const mz of [2, 14]) {
          b.box(0.25, 6.2, 0.25, rx - 4.3, 6.7, -mz, '#6f777c');
          b.box(5.2, 0.12, 0.12, rx - 1.8, 9.2, -mz, '#6f777c');
        }
        b.box(0.03, 0.03, M, rx - 2, 8.9, -M / 2, '#2a2d30');
        b.box(0.03, 0.03, M, rx + 2, 8.9, -M / 2, '#2a2d30');
        if (part >= 2 && part <= 5) localTrain(k, rx - 2, part);
      } else {
        // The old bridge beside the new one: stone arches, fallen in the middle, its piers still standing.
        const ox = -(half + 12);
        const mid = Math.floor(count / 2);
        const fallen = Math.abs(part - mid) <= 1;
        for (const pz of [0, 12]) {
          // Masonry piers with cutwaters, darker where the river has worked at them.
          b.box(5.6, -W + (fallen ? -0.4 : 0.6), 2.6, ox, (W + (fallen ? -0.4 : 0.6)) / 2, -pz - 0.01, '#a39782');
          b.box(5.7, 1.2, 2.7, ox, W + 0.6, -pz, '#6e6452');
          b.cylinder(1.3, -W, ox, W / 2, -pz - 1.3, '#a39782', 3);
        }
        if (!fallen) {
          // Two arches per span: voussoir blocks in a half circle, spandrel wall and parapet over them.
          for (const az of [6, 18]) {
            for (let i = 0; i <= 8; i++) {
              const a = (i / 8) * Math.PI;
              const yy = W + 0.6 + Math.sin(a) * 4.2;
              const zz = -az + Math.cos(a) * 5.4;
              b.box(5.6, 0.9, 1.1, ox, yy, zz, '#b3a68e', a - Math.PI / 2, 0, 0);
            }
          }
          b.box(5.8, 1.4, M, ox, 0.2, -M / 2, '#a89c86');
          for (const s of [-1, 1]) b.box(0.4, 0.8, M, ox + s * 2.7, 1.3, -M / 2, '#b8ac94');
        } else {
          // The fallen span: broken deck slabs half sunk in the river, a lorry's wreck among them.
          b.box(5.8, 0.9, 9, ox, W + 0.5, -6, '#9a8f7c', 0.18, 0, 0.1);
          b.box(5.6, 0.9, 7, ox + 0.5, W + 0.3, -17, '#9a8f7c', -0.25, 0.1, -0.08);
          if (part === mid) b.box(2.4, 2.2, 6, ox - 0.8, W + 0.6, -11, '#4a5a6e', 0.4, 0.3, 1.2);
        }
        // On the near bank a temple's stone steps go down to the water (the Savitri at Mahad).
        if (kind === 'savitri' && first) {
          for (let i = 0; i < 6; i++) b.box(10, 0.5, 1.2, half + 30, W + 0.25 + i * 0.5, -12 + i * 1.2, '#a8a08e');
          b.box(4, 4, 4, half + 30, 0.8 + 2, -6, '#e8dcc0');
          b.cylinder(2.6, 4, half + 30, 0.8 + 6, -6, '#c97a3a', 8, 0.3);
          b.box(0.1, 1.2, 0.5, half + 30, 0.8 + 8.4, -6, '#c8281f');
        }
      }
      // Bamboo stakes for the fishermen's nets, standing in the water in rows.
      if (kind !== 'kali') {
        const sx = rng.range(9, 22);
        for (let i = 0; i < 6; i++) {
          const h = rng.range(2.4, 3.4);
          b.box(0.09, h, 0.09, sx + i * 0.2, W + h / 2 - 0.3, -2 - i * 3.4, '#6b5a3c', rng.range(-0.08, 0.08), 0, rng.range(-0.08, 0.08));
        }
        b.box(0.03, 0.5, 17, sx + 0.5, W + 1.6, -10.5, '#3a3a34');
      }
      // The lamps' light on the water at night.
      if (k.night) for (const side of [-1, 1]) k.pools.push(side * (half + 5), -(part % 2 ? 4 : 16), 3.2, 0);
      // A fishing boat now and then.
      if (rng.chance(0.4)) {
        const x = rng.range(14, 40);
        const z = -rng.range(4, 20);
        b.box(1.6, 0.6, 5, x, W + 0.25, z, kind === 'kali' ? '#2e6fb7' : '#c9542a', 0, 0.4, 0);
        b.box(1.0, 0.8, 1.2, x, W + 0.9, z + 0.6, '#e8e2d4', 0, 0.4, 0);
        b.box(0.06, 2.2, 0.06, x, W + 1.6, z - 1, '#6b5a3c');
      }
      // A pylon line crossing the creek.
      if (kind === 'vashi' && part === 3) for (const px of [28, 60]) pylon(k, px, -12);
      // Name board where the bridge starts.
      if (first) {
        b.box(0.14, 3.4, 0.14, half + 2.6, 1.7, -3, '#5d6266');
        b.box(0.14, 3.4, 0.14, half + 6.4, 1.7, -3, '#5d6266');
        board(k, cell, 4.2, 1.05, half + 4.5, 3.2, -2.9);
      }
    },
  };
}

/** A lattice power pylon standing in the water. */
function pylon(k: SightKit, x: number, z: number): void {
  const { b } = k;
  const h = 26;
  b.box(3.4, 1.2, 3.4, x, W + 0.5, z, '#8a8478');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.18, h, 0.18, x + sx * 1.1, h / 2, z + sz * 1.1, '#8a8e90', sz * 0.04, 0, -sx * 0.04);
  for (let y = 3; y < h; y += 3.2) {
    b.box(2.4 - y * 0.03, 0.08, 0.08, x, y, z - 1.0, '#8a8e90', 0, 0, 0.5);
    b.box(2.4 - y * 0.03, 0.08, 0.08, x, y, z + 1.0, '#8a8e90', 0, 0, -0.5);
  }
  for (const y of [h - 6, h - 2]) b.box(7, 0.16, 0.3, x, y, z, '#8a8e90');
}

/** A Mumbai local stopped on the bridge: cream coaches, a maroon band, open doors, dark windows. */
function localTrain(k: SightKit, x: number, part: number): void {
  const { b, glow } = k;
  for (let c = 0; c < 2; c++) {
    const z0 = -c * 12 - 0.4;
    const len = 11.4;
    const zc = z0 - len / 2;
    b.box(3.4, 3.4, len, x, 5.6, zc, '#e6e1d6');
    b.box(3.42, 0.5, len, x, 4.4, zc, '#6a2340');
    b.box(3.42, 0.18, len, x, 6.95, zc, '#8a8d92');
    b.box(3.0, 0.3, len - 0.4, x, 7.4, zc, '#b4b1aa');
    for (let w = 0; w < 4; w++) {
      const wz = z0 - 1.6 - w * 2.8;
      // Doors stand open on a Mumbai local: dark gaps, with a lit one here and there at night.
      if (w === 0 || w === 3) {
        b.box(3.44, 2.4, 1.3, x, 5.3, wz, '#24272b');
        if (k.night && (w + part) % 3 === 0) glow.box(3.46, 0.9, 0.8, x, 5.9, wz, '#ffe6b0');
      } else {
        b.box(3.44, 0.9, 1.8, x, 6.0, wz, '#3a4652');
      }
    }
    for (const bz of [z0 - 1.8, z0 - len + 1.8]) for (const s of [-1, 1]) b.cylinder(0.42, 0.25, x + s * 1.2, 4.1, bz, '#202224', 8);
  }
  // A pantograph on the first coach, up against the wire.
  b.box(0.08, 1.4, 1.0, x, 8.1, -3, '#2a2d30', 0.5, 0, 0);
}

/** A green overhead gantry across the highway with the real place names. */
function gantry(cell: Cell | undefined): SightHook {
  return {
    bare: false,
    build(k) {
      const { b, glow, half } = k;
      const z = -M / 2;
      const px = half + 2.0;
      for (const s of [-1, 1]) {
        // Steel posts on concrete plinths, with a step ladder.
        b.box(1.2, 0.6, 1.2, s * px, 0.3, z, '#a49d90');
        b.cylinder(0.24, 7.2, s * px, 3.9, z, '#7d8386', 10);
        for (let y = 1.2; y < 6.5; y += 0.5) b.box(0.5, 0.05, 0.05, s * px, y, z + 0.32, '#5d6266');
      }
      // Truss: two chords and the diagonals between them.
      for (const y of [6.7, 7.7]) b.box(2 * px, 0.14, 0.14, 0, y, z, '#7d8386');
      for (let x = -px + 0.6; x < px - 0.4; x += 1.2) b.box(0.07, 1.4, 0.07, x, 7.2, z, '#7d8386', 0, 0, 0.7);
      b.box(2 * px, 0.08, 0.7, 0, 6.6, z + 0.35, '#5d6266');
      board(k, cell, Math.min(8, 2 * half - 0.6), 2.0, 0, 7.4, z + 0.3);
      if (k.night) for (const x of [-2.4, 0, 2.4]) glow.box(0.4, 0.06, 0.12, x, 6.3, z + 0.7, '#f4f8ff');
    },
  };
}

/** The welcome arch on the highway at the Goa border: white, with tiled pavilions on the piers. */
function goaArch(cell: Cell | undefined): SightHook {
  return {
    bare: false,
    build(k) {
      const { b, glow, half } = k;
      const z = -M / 2;
      const px = half + 2.6;
      for (const s of [-1, 1]) {
        const x = s * px;
        b.box(2.6, 0.5, 2.6, x, 0.25, z, '#cfc6b2');
        b.box(2.1, 7.4, 2.1, x, 4.0, z, '#f4f0e6');
        for (const y of [1.4, 4.8]) b.box(2.3, 0.22, 2.3, x, y, z, '#d9b86a');
        // Small pavilion on top: pillars and a red tiled pyramid roof.
        for (const dx of [-0.8, 0.8]) for (const dz of [-0.8, 0.8]) b.box(0.22, 1.6, 0.22, x + dx, 8.5, z + dz, '#f4f0e6');
        b.box(2.5, 0.2, 2.5, x, 9.4, z, '#e8e0cc');
        b.cylinder(1.9, 1.3, x, 10.15, z, '#a8452a', 4, 0.05);
        b.box(0.08, 0.6, 0.08, x, 11.1, z, '#d9b86a');
        // A lamp on each pier and a halo at night.
        glow.box(0.5, 0.7, 0.5, x - s * 1.15, 3.3, z + 0.6, '#ffe2a8');
        if (k.night) addHalo(x - s * 1.15, 3.3, z + 0.6, 0.9, 0xffd28a);
      }
      // The arch: a segmental curve of white blocks between the piers, a cornice and the board.
      const span = 2 * px - 2.1;
      const n = 13;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const a = Math.PI * u;
        const x = -span / 2 + span * u;
        const y = 6.2 + Math.sin(a) * 1.4;
        b.box(span / n + 0.12, 0.9, 1.4, x, y, z, '#f4f0e6', 0, 0, Math.cos(a) * 0.42);
      }
      b.box(span + 2, 0.4, 1.6, 0, 8.2, z, '#e8e0cc');
      b.box(span + 2.2, 0.16, 1.7, 0, 8.45, z, '#d9b86a');
      board(k, cell, 6.6, 1.5, 0, 9.4, z + 0.85);
      // Palms either side.
      for (const s of [-1, 1]) for (const dz of [-4, 5]) {
        const x = s * (half + 6 + (dz > 0 ? 1.5 : 0));
        const h = 8 + (dz > 0 ? 1.5 : 0);
        b.cylinder(0.18, h, x, h / 2, z + dz, '#6b5a44', 6, 0.14);
        for (let f = 0; f < 6; f++) b.box(2.6, 0.08, 0.6, x + Math.cos(f * 1.05) * 1.2, h, z + dz + Math.sin(f * 1.05) * 1.2, '#3f7a3a', 0, -f * 1.05, -0.38);
      }
    },
  };
}

/** A white Goan church by the road: twin bell towers, a scrolled gable, a cross in the forecourt. */
function goaChurch(): SightHook {
  return {
    bare: false,
    clear: 1,
    build(k) {
      const { b, glow, half } = k;
      const fx = half + 9;
      const z = -M / 2;
      const lime = '#f4f1ea';
      const trim = '#3f6fa8';
      // Forecourt: laterite wall with a gate, a paved yard and the cross on its stepped pedestal.
      k.b.box(30, 0.04, M, half + 17, 0.02, z, '#b9a68a');
      for (const dz of [-1, 1]) b.box(0.4, 1.1, 8, half + 2.2, 0.55, z + dz * 7.2, '#a0543a');
      for (const dz of [-1, 1]) b.box(0.6, 2.0, 0.6, half + 2.2, 1.0, z + dz * 3, lime);
      b.box(1.6, 0.4, 1.6, half + 5.2, 0.2, z, '#e8e2d4');
      b.box(1.0, 0.5, 1.0, half + 5.2, 0.65, z, '#e8e2d4');
      b.box(0.5, 1.4, 0.5, half + 5.2, 1.6, z, lime);
      b.box(0.16, 1.6, 0.16, half + 5.2, 3.1, z, lime);
      b.box(0.16, 0.16, 0.9, half + 5.2, 3.4, z, lime);
      // The facade faces the road (-x). Nave behind it with a red tiled roof.
      b.box(16, 6.5, 11, fx + 8.5, 3.25, z, '#ece7dc');
      b.box(16.4, 0.3, 11.6, fx + 8.5, 6.6, z, '#d9d2c4');
      b.cylinder(8.2, 3.2, fx + 8.5, 8.3, z, '#a8452a', 4, 0.2);
      b.box(1.2, 10.5, 11.8, fx, 5.25, z, lime);
      for (const y of [3.6, 7.2, 10.4]) b.box(1.5, 0.3, 12.2, fx - 0.1, y, z, '#e2dccf');
      // Door and windows, arched, with blue trim.
      b.box(0.1, 3.0, 1.9, fx - 0.62, 1.5, z, '#3a2418');
      b.cylinder(0.95, 0.1, fx - 0.62, 3.0, z, '#3a2418', 10);
      b.box(0.12, 3.3, 2.3, fx - 0.6, 1.6, z, trim);
      for (const dz of [-3.4, 3.4]) {
        b.box(0.1, 1.6, 0.9, fx - 0.62, 5.4, z + dz, '#2a3440');
        b.box(0.12, 1.8, 1.1, fx - 0.6, 5.4, z + dz, trim);
      }
      b.cylinder(0.6, 0.1, fx - 0.65, 8.6, z, '#2a3440', 12);
      // Scrolled gable: stepped, with curls at the shoulders and the cross on top.
      b.box(1.0, 1.4, 6.6, fx, 11.2, z, lime);
      b.box(1.0, 1.0, 3.6, fx, 12.4, z, lime);
      for (const dz of [-1, 1]) b.ellipsoid(0.45, 0.55, 0.55, fx, 11.6, z + dz * 3.6, lime, 10);
      b.box(0.2, 2.0, 0.2, fx, 13.9, z, lime);
      b.box(0.2, 0.2, 1.1, fx, 14.3, z, lime);
      // Bell towers with domed caps and a bell in each arch.
      for (const dz of [-1, 1]) {
        const tz = z + dz * 6.4;
        b.box(3.4, 13.2, 3.4, fx + 0.9, 6.6, tz, lime);
        for (const y of [3.6, 7.2, 10.4, 13.2]) b.box(3.7, 0.3, 3.7, fx + 0.9, y, tz, '#e2dccf');
        b.box(0.1, 1.6, 1.2, fx - 0.82, 11.9, tz, '#2a2620');
        b.cylinder(0.32, 0.5, fx - 0.5, 11.9, tz, '#9a7a3a', 8, 0.18);
        b.ellipsoid(1.6, 1.4, 1.6, fx + 0.9, 13.4, tz, lime, 12);
        b.box(0.12, 1.1, 0.12, fx + 0.9, 15.2, tz, lime);
        b.box(0.12, 0.12, 0.6, fx + 0.9, 15.4, tz, lime);
      }
      if (k.night) {
        glow.box(0.06, 1.4, 0.7, fx - 0.68, 5.4, z - 3.4, '#ffd690');
        glow.box(0.08, 0.6, 0.4, half + 5.2, 2.3, z + 0.3, '#ffe2a8');
        addHalo(half + 5.2, 2.0, z + 0.4, 0.8, 0xffcf8a);
        k.pools.push(half + 5.2, z, 2.6, 1);
      }
      // Palms and a frangipani by the wall.
      for (const [dx, dz, h] of [[4, -10, 9], [24, 9, 10], [26, -9, 8.5]] as const) {
        const x = half + dx;
        b.cylinder(0.18, h, x, h / 2, z + dz, '#6b5a44', 6, 0.14);
        for (let f = 0; f < 6; f++) b.box(2.6, 0.08, 0.6, x + Math.cos(f * 1.05) * 1.2, h, z + dz + Math.sin(f * 1.05) * 1.2, '#3f7a3a', 0, -f * 1.05, -0.38);
      }
      b.surface = Surf.Leaf;
      b.puff(1.3, half + 3.6, 1.8, z + 8, '#4f7a3a', 0.8);
      b.surface = Surf.Generic;
      for (let i = 0; i < 5; i++) b.blob(0.16, half + 3.2 + (i % 3) * 0.4, 2.2 + (i % 2) * 0.4, z + 7.4 + i * 0.3, '#fff4e0', 0.7);
    },
  };
}

/** The railway over the road in Kasara Ghat: steel girders on basalt piers, a goods train stopped on it. */
function railBridge(): SightHook {
  return {
    bare: false,
    build(k) {
      const { b, glow, half } = k;
      const z = -M / 2;
      const y = 8.2;
      const span = 2 * half + 14;
      // Piers: masonry, the valley one running down to the valley floor.
      b.box(3, y, 5, -(half + 5.5), y / 2 - 0.2, z, '#5c574f');
      b.box(3, y + 26, 5, half + 7, (y - 26) / 2, z, '#5c574f');
      for (const x of [-(half + 5.5), half + 7]) b.box(3.4, 0.5, 5.4, x, y, z, '#6f6a60');
      // Plate girders, the deck and two tracks across.
      for (const dz of [-1.9, 1.9]) {
        b.box(span, 1.6, 0.3, 0.75, y + 0.5, z + dz, '#4a4f52');
        for (let x = -span / 2 + 1.5; x < span / 2; x += 2.2) b.box(0.08, 1.6, 0.34, x + 0.75, y + 0.5, z + dz, '#3d4245');
      }
      b.box(span, 0.4, 4, 0.75, y - 0.1, z, '#3a3f44');
      for (const dz of [-0.8, 0.8]) b.box(span, 0.1, 0.08, 0.75, y + 0.2, z + dz, '#9aa0a4');
      // Overhead wire masts at each end.
      for (const x of [-(half + 5.5), half + 7]) {
        b.box(0.25, 6.5, 0.25, x, y + 3.2, z + 2.4, '#6f777c');
        b.box(0.12, 0.12, 4, x, y + 6.2, z + 0.6, '#6f777c');
      }
      b.box(span + 8, 0.03, 0.03, 0.75, y + 5.9, z, '#2a2d30');
      // A goods train, stopped: brown covered wagons.
      for (let w = 0; w < 3; w++) {
        const x = -span / 2 + 4 + w * 8.6;
        b.box(8, 3.2, 3.0, x, y + 2.0, z, w === 1 ? '#5a3a2a' : '#6b4330');
        b.box(8.1, 0.2, 3.1, x, y + 3.7, z, '#4a3022');
        b.box(1.6, 2.2, 0.06, x, y + 1.9, z + 1.52, '#3a2418');
      }
      // Under the bridge: a drain of monsoon water and a warning board.
      b.box(0.8, 0.9, 0.06, -(half + 3.4), 1.6, z + 3, '#f2c230');
      b.box(0.08, 1.2, 0.08, -(half + 3.4), 0.6, z + 3, '#3a3f44');
      if (k.night) glow.box(0.3, 0.2, 0.2, -(half + 5.5), y - 1.0, z + 2.6, '#ffcf8a');
    },
  };
}

/**
 * The hook that builds `part` of a sight `count` blocks long. `cell` is its road sign, if any.
 */
export function sightHook(kind: Sight, part: number, count: number, cell: Cell | undefined): SightHook {
  switch (kind) {
    case 'vashi':
    case 'savitri':
    case 'kali':
      return bridge(kind, part, count, cell);
    case 'gantry':
      return gantry(cell);
    case 'goaarch':
      return goaArch(cell);
    case 'goachurch':
      return goaChurch();
    case 'railbridge':
      return railBridge();
  }
}

/** How many road blocks each sight takes. */
export const SIGHT_BLOCKS: Record<Sight, number> = { vashi: 11, savitri: 8, kali: 9, gantry: 1, goaarch: 1, goachurch: 1, railbridge: 1 };
