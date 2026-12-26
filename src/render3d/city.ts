import { shopfront } from './shopfront';
import * as THREE from 'three';
import { STREAK } from './lamps';
import { Rng } from '../core/rng';
import type { CityStyle } from '../data/maps';
import { Surf } from './surfaces';
import { GeoBuilder } from './geo';
import { shadeHex } from './tint';
import { waterStrip } from './water';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { benchSitter, footpathZombie, parkedTaxi, streetPerson, twoWheeler } from './props';
import { CrowdBuilder } from './crowd';
import { outbreakProps, takeFires } from './outbreak';
import { Placer } from './placement';
import { addBoat, konkanLook } from './boats';
import { byTheWall, canopyTree, gulmohar, mastTree, palm, planeTree, shrub, sward, verge, winterTree } from './flora';
import { floorLedge, framedWindow, roofParapet } from './facade';
import { awning, blend, dressFront, flatsFront, gallery, groundFloor, pane, railing, shutterDown } from './fronts';
import { FOOTPATH_W, KERB_H, KERB_W, VERGE_H, type Verge, vergeOf } from './footway';
import { hamlet, shopRow, type BoardFn } from './village';
import { farHill, fieldDetail, ghatCliff, ghatValley, shoulderLitter } from './terrain';

/** Length of one street block along the road, metres. Lane dashes repeat every 6 m, so this is a multiple of 6. */
export const CHUNK_M = 24;
const CURB_W = KERB_W;
const WALK_W = FOOTPATH_W;
const WALK_H = VERGE_H.footpath;

export interface BlockGeometry {
  /** Lit by the scene. */
  main: THREE.BufferGeometry;
  /** Self-lit parts: lit windows, lamp heads, shop interiors. They glow at night. */
  glow: THREE.BufferGeometry;
  /** Light pools on the ground under lamps and shop fronts, drawn additively at night. */
  pools: THREE.BufferGeometry;
  /** Shop boards and billboards, textured from the sign atlas. */
  signs: THREE.BufferGeometry;
  /** What lies beside the road here (footway.ts). */
  verge: Verge;
  /** Sea, lake and river, drawn with the moving water shader. */
  water: THREE.BufferGeometry;
  /** People and footpath zombies, animated by the crowd shader. */
  crowd: THREE.BufferGeometry;
  /** Fires burning in it, as x, y, z, height runs (see FireLayer). */
  fires: number[];
}

/**
 * Glows round lamp heads and fires in the block being built: x, y, z, radius, colour (as a
 * number). They go into the block's pools mesh, so they cost no extra draw and show only at night.
 */
let haloParts: number[] = [];
/** Each halo's lamp seed (see lamps.ts), 0 for lights that never fail. */
let haloLamp: number[] = [];
export function addHalo(x: number, y: number, z: number, r: number, colour: number, lamp = 0): void {
  haloParts.push(x, y, z, r, colour);
  haloLamp.push(lamp);
}

/**
 * A street lamp's seed for the failing-power flicker, from the block's seed and the lamp's side,
 * so the layout's own random sequence is untouched. In (0.02, 1).
 */
export function lampSeed(blockSeed: number, side: number): number {
  const v = Math.sin(blockSeed * 12.9898 + side * 78.233) * 43758.5453;
  return 0.02 + (v - Math.floor(v)) * 0.97;
}
/** Adds this block's haloes to its pools: a flat disc and two crossed upright cards each. */
function takeHalos(quads: GeoBuilder): void {
  const h = haloParts;
  const lamp = haloLamp;
  haloParts = [];
  haloLamp = [];
  for (let i = 0; i < h.length; i += 5) {
    const r = h[i + 3]!;
    const col = h[i + 4]!;
    quads.sway = lamp[i / 5] ?? 0;
    const flat = new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2);
    quads.add(flat, col, h[i]!, h[i + 1]!, h[i + 2]!);
    for (const ry of [Math.PI / 4, -Math.PI / 4]) quads.add(new THREE.PlaneGeometry(r * 2, r * 2), col, h[i]!, h[i + 1]!, h[i + 2]!, 0, ry, 0);
  }
  quads.sway = 0;
}

/** Water strips for the block being built (blocks are built one at a time). */
let waterParts: THREE.BufferGeometry[] = [];
const takeWater = (): THREE.BufferGeometry => {
  const parts = waterParts;
  waterParts = [];
  if (!parts.length) return new THREE.BufferGeometry();
  const g = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
  for (const p of parts) p.dispose();
  g.computeBoundingSphere();
  return g;
};

type Cell = [number, number, number, number];

/** What a route sight (a real place on a drive: a bridge, a gantry, an arch) builds into its block. */
export interface SightKit {
  b: GeoBuilder;
  glow: GeoBuilder;
  /** Faces textured from the sign atlas. */
  signs: GeoBuilder;
  /** Light pools on the ground: x, z, radius, warm (1) or orange (0). */
  pools: number[];
  rng: Rng;
  half: number;
  terrain: CityStyle['terrain'];
  night: boolean;
  /** Moving water from x0 to x1 across the block, at height y. */
  water(x0: number, x1: number, y: number, colour: string): void;
}
export interface SightHook {
  /** True: the sight is the whole block (a bridge); false: it stands in an ordinary block. */
  bare: boolean;
  /** Leaves this roadside empty (kerb and shoulder only) for the sight to fill. */
  clear?: -1 | 1;
  build(k: SightKit): void;
}

/** Moves a pick on to the next one that hasn't been used lately, so the same shop never stands twice in a row. */
export function noRepeat(n: number): (i: number) => number {
  const last: number[] = [];
  return (i) => {
    while (last.includes(i)) i = (i + 1) % n;
    last.push(i);
    if (last.length > Math.min(6, n - 1)) last.shift();
    return i;
  };
}

/** Builds the static parts of one street block (both roadsides). Road is separate. */
export function buildBlock(style: CityStyle, seed: number, roadW: number, signCells: Cell[] = [], hook?: SightHook): BlockGeometry {
  /** Big things on the kerb (parked taxis, scooter rows) claim their ground, so wrecks land elsewhere. */
  const placer = new Placer();
  waterParts = [];
  // Anything left over from pieces built outside a block (the cinematics) is not this block's.
  haloParts = [];
  haloLamp = [];
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  const signs = new GeoBuilder();
  const crowd = new CrowdBuilder();
  const fresh = noRepeat(signCells.length);
  const sign = (w: number, h: number, x: number, y: number, z: number, side: number): void => {
    if (!signCells.length) return;
    signs.addAtlas(new THREE.PlaneGeometry(w, h), signCells[fresh(rng.int(0, signCells.length))]!, x, y, z, (-side * Math.PI) / 2);
  };
  const pools: number[] = [];
  const rng = new Rng(seed);
  const kit = (): SightKit => ({
    b, glow, signs, pools, rng, half: roadW / 2, terrain: style.terrain, night: style.litRate > 0.3 || style.litRate === 0.12,
    water: (x0, x1, y, colour) => waterParts.push(waterStrip(x0, x1, 0, -CHUNK_M, y, colour, false)),
  });
  if (hook?.bare) {
    hook.build(kit());
    return assembleBlock(b, glow, signs, pools, crowd, vergeOf(style.terrain, true));
  }
  if (style.terrain !== 'city') return buildOpenRoad(style, seed, roadW, hook ? { hook, kit: kit(), b, glow, signs, pools } : undefined, signCells);
  const pick = <T>(arr: T[]): T => arr[rng.int(0, arr.length)]!;
  const half = roadW / 2;
  const lotX = half + CURB_W + WALK_W;
  // On lake maps, about half the blocks have water on the left instead of buildings.
  const lakeLeft = style.lake && rng.chance(0.55);
  // On river maps, some blocks are a bridge: water on both sides, stone balustrades.
  const bridge = style.river && rng.chance(0.25);
  const india = style.furniture === 'india';
  // About one block in seven carries the city's landmark on the right.
  const landmarkHere = !!style.landmark && !bridge && rng.chance(0.14);
  // Mumbai: now and then the suburban railway crosses over the street, with a local on it. Its piers
  // take the first metres of the footpath, and nothing else starts there.
  const railway = style.landmark === 'terminus' && !landmarkHere && !hook && new Rng(seed ^ 0x5bd1).chance(0.1);
  if (railway) for (const s of [-1, 1]) placer.reserve({ x: s * (half + CURB_W + 0.75), z: -3.2, hw: 0.6, hl: 2.45, yaw: 0 }, 'pier');
  const openFrom = railway ? 6.4 : 0;

  for (const side of [-1, 1] as const) {
    // Curb: painted stripes, 1 m each.
    b.surface = Surf.Concrete;
    // (Its own dice, so what follows stands where it always stood.)
    const wear = new Rng(seed * 13 + side + 3);
    for (let z = 0; z < CHUNK_M; z++) {
      // Painted once, and driven against ever since: some stones have hardly any paint left.
      const paint = blend(z % 2 === 0 ? style.curbA : style.curbB, '#6f6b62', wear.chance(0.14) ? 0.7 : wear.range(0.08, 0.34));
      b.box(CURB_W, KERB_H.footpath, 0.985, side * (half + CURB_W / 2), KERB_H.footpath / 2, -z - 0.5, paint);
    }
    // Footpath and the ground behind it: laid in blocks in Indian cities, in slabs elsewhere.
    if (india) b.surface = Surf.Tile;
    b.box(WALK_W, WALK_H, CHUNK_M, side * (half + CURB_W + WALK_W / 2), WALK_H / 2, -CHUNK_M / 2, style.footpath);
    b.surface = Surf.Concrete;
    footpathMarks(b, wear, side * (half + CURB_W + WALK_W / 2), side * (half - 0.2), style.footpath, india);
    b.surface = Surf.Generic;

    /** Where what is built begins, for the trees before it: its ends along the road, and how far out its walls and balconies come. */
    const fronts: Array<{ z0: number; z1: number; at: number }> = [];
    if (hook?.clear === side) continue;
    if (bridge) {
      buildBridgeSide(b, glow, rng, lotX, side, pools);
    } else if (side === -1 && lakeLeft) {
      buildLakeside(b, glow, rng, style, lotX, pools);
    } else {
      b.surface = Surf.Concrete;
      b.box(40, 0.02, CHUNK_M, side * (lotX + 20), 0.0, -CHUNK_M / 2, style.ground);
      b.surface = Surf.Generic;
      // Buildings, packed along the block.
      const row: EndWall[] = [];
      let z = 0;
      if (landmarkHere && side === 1) {
        if (style.landmark === 'elevated') elevatedTrack(b, glow, half + CURB_W + WALK_W / 2, side);
        else z = buildLandmark(b, glow, style, lotX, side);
      }
      while (z < CHUNK_M - 2) {
        const from = z;
        /** How far its balconies come out of its face. */
        let out = 0;
        const roll = rng.next();
        let acc = style.towers;
        const kind =
          roll < acc ? 'tower'
          : roll < (acc += style.chawls) ? 'chawl'
          : roll < (acc += style.skyscrapers) ? 'sky'
          : roll < (acc += style.terraces) ? 'terrace'
          : 'house';
        if (kind === 'sky') {
          z += buildSkyscraper(b, glow, rng, style, lotX, side, z, signCells.length ? sign : null, row);
          fronts.push({ z0: from, z1: z, at: lotX + 0.6 });
          continue;
        }
        if (kind === 'terrace') {
          z += buildTerrace(b, glow, rng, style, lotX, side, z, sign, pools);
          fronts.push({ z0: from, z1: z, at: lotX + 0.4 });
          continue;
        }
        const width = Math.min(CHUNK_M - z, kind === 'chawl' ? rng.range(9, 14) : kind === 'tower' ? rng.range(7, 10) : rng.range(4.5, 8));
        const depth = kind === 'tower' ? rng.range(10, 14) : rng.range(7, 11);
        const setback = kind === 'tower' ? rng.range(2, 5) : 0.6;
        const floors =
          kind === 'tower' ? rng.int(10, 17) : kind === 'chawl' ? rng.int(3, 5) : rng.int(style.minFloors, style.maxFloors + 1);
        const fh = 3;
        // A house with a shop in it: a higher ground floor, with room for the board over the canvas.
        const shop = kind === 'house' && rng.chance(0.8);
        const base = shop ? 0.95 : 0;
        const h = floors * fh + 0.6 + base;
        const cx = side * (lotX + setback + depth / 2);
        const cz = -(z + width / 2);
        const face = side * (lotX + setback) - side * 0.02;
        const wall = kind === 'tower' ? pick(['#d9dfe6', '#c3ced8', '#e9e4da', '#9fb3c6']) : pick(style.walls);
        // Cement render on Indian buildings, brick on old houses elsewhere.
        b.surface = kind === 'tower' ? Surf.Concrete : india ? Surf.Plaster : Surf.Brick;
        b.box(depth, h, width - 0.3, cx, h / 2, cz, wall);
        b.surface = Surf.Generic;
        b.box(depth + 0.2, 0.35, width - 0.1, cx, h + 0.17, cz, style.roofTrim);
        row.push({ face: side * (lotX + setback), depth, z0: z, z1: z + width, h, fh, tower: kind === 'tower', wall });

        if (kind === 'tower') {
          if (india) out = 1.15;
          // Flats, with a balcony each; elsewhere offices behind bands of glass.
          if (india) flatsFront(b, glow, rng, face, side, cz, width - 0.5, floors, fh, wall, style.litRate, style.window, style.windowLit);
          else for (let f = 1; f < floors; f++) {
            const y = f * fh + 1.3;
            pane(b, glow, rng, face, side, 0.05, y, cz, width - 1.2, 1.5, rng.chance(style.litRate * 0.8), '#3d5872', style.windowLit);
            if (!GeoBuilder.facade) continue;
            // Mullions and a spandrel ledge, so the glass reads as panels.
            const n = Math.max(2, Math.floor((width - 1.2) / 1.4));
            for (let k = 1; k < n; k++) b.box(0.08, 1.5, 0.07, face - side * 0.06, y, cz - (width - 1.2) / 2 + (k * (width - 1.2)) / n, '#cfd6de');
            b.box(0.14, 0.1, width - 1.0, face - side * 0.04, y - 0.8, cz, '#e3e7ec');
          }
          roofParapet(b, cx, cz, depth, width - 0.3, h + 0.35, wall, '#9aa0a6');
          b.box(2.2, 2.6, 2.6, cx, h + 1.3, cz, '#b9c0c8');
          // Compound wall and gate in front of the setback.
          b.box(0.25, 1.1, width - 0.3, side * (lotX + 0.3), 0.55, cz, '#d8d2c4');
        } else if (kind === 'chawl') {
          out = 1.2;
          // Wooden galleries along every floor, doors in a row behind them, and tiles over the top one.
          const wood = pick(['#6b4a34', '#4f5f4c', '#7a5a3c', '#54525a']);
          for (let f = 0; f < floors; f++) {
            const y = f * fh;
            if (f > 0) {
              b.surface = Surf.Wood;
              b.box(1.2, 0.12, width - 0.4, face - side * 0.6, y + 0.02, cz, '#8d8478');
              gallery(b, rng, face, side, y + 0.1, fh, cz, width - 0.4, wood);
            }
            const doors = Math.floor((width - 1) / 2);
            b.surface = Surf.Plaster;
            for (let d = 0; d < doors; d++) {
              const dz = -(z + 1 + d * 2 + 0.5);
              const [tall, mid] = d % 2 === 0 ? [2.1, 1.2] : [1.25, 1.6];
              b.box(0.08, tall + 0.16, 1.06, face - side * 0.01, y + mid, dz, style.roofTrim);
              pane(b, glow, rng, face, side, 0.06, y + mid, dz, 0.9, tall, rng.chance(style.litRate), style.window, style.windowLit);
            }
          }
          b.surface = Surf.Tile;
          b.box(2, 0.1, width - 0.1, face - side * 0.55, h - 0.02, cz, '#8a4a36', 0, 0, side * 0.34);
          b.surface = Surf.Generic;
          dressFront(b, rng, face, side, cz, width - 0.3, h, fh, wall, style.roofTrim, false, india);
        } else {
          // Ordinary building: black water tanks and a stair box on the roof.
          const tanks = rng.int(0, 3);
          // In a row on the back half of the roof, clear of each other and of the stair box: tanks
          // dropped anywhere used to overlap, and their tops (all at one height) z-fought.
          for (let i = 0; i < tanks; i++) {
            const tz = cz + (i - (tanks - 1) / 2) * 1.3 + rng.range(-0.1, 0.1);
            b.cylinder(0.55, 1.1, cx - side * depth * 0.18 + rng.range(-0.3, 0.3), h + 0.9, tz, '#1d1e22', 10);
          }
          if (rng.chance(0.5)) b.box(1.6, 1.6, 1.8, cx + side * depth * 0.25, h + 0.8, cz, '#d9d4cc');
          const cols = Math.max(1, Math.floor((width - 1) / 1.7));
          const frame = india ? pick(['#efe9dc', '#d9d2c2', '#c9bfa8', '#f2efe6']) : '#e8e4da';
          roofParapet(b, cx, cz, depth, width - 0.3, h + 0.35, wall, pick(['#8a8478', '#7a756c', '#948d80']));
          for (let f = 1; f < floors; f++) {
            if (f > 1) floorLedge(b, face, side, f * fh + 0.1 + base, cz, width - 0.4, style.roofTrim);
            for (let c = 0; c < cols; c++) {
              const wz = -(z + 0.85 + c * ((width - 1.2) / cols) + 0.4);
              framedWindow(b, glow, rng, face, side, f * fh + 1.4 + base, wz, 0.95, 1.3, rng.chance(style.litRate), style.window, style.windowLit, frame, india, f > 1);
              if (!GeoBuilder.facade && rng.chance(0.3)) b.box(0.5, 0.12, 1.2, face - side * 0.25, f * fh + 0.7 + base, wz, style.roofTrim);
            }
          }
          // Balconies on some: a slab out from one bay on every floor, a railing, and washing.
          if (india && GeoBuilder.facade && floors > 2 && width > 3.2 && rng.chance(0.3)) {
            const bw = Math.min(2.4, width - 1.2);
            out = 1.1;
            const bz = cz + (rng.chance(0.5) ? 1 : -1) * (width / 2 - 0.6 - bw / 2);
            for (let f = 1; f < floors; f++) {
              const y = f * fh + 0.12 + base;
              b.surface = Surf.Concrete;
              b.box(1.0, 0.14, bw, face - side * 0.5, y, bz, style.roofTrim);
              railing(b, face, side, y + 0.07, bz, bw, 0.97, '#3a3b40');
              b.surface = Surf.Fabric;
              if (rng.chance(0.5)) {
                // Clothes a hand apart, as many as the railing holds, so no two share a face.
                const n = Math.max(1, Math.floor(bw / 0.75));
                for (let k = 0; k < n; k++) {
                  b.box(0.03, rng.range(0.4, 0.7), 0.45, face - side * 1.05, y + 0.62, bz - bw / 2 + (k + 0.5) * (bw / n), pick(['#e05a47', '#3f7fd0', '#f2c230', '#f4f0e6', '#2f9e74', '#b46bff']));
                }
              }
              b.surface = Surf.Generic;
            }
          }
          // Ground floor: a shop, open and lit or shuttered, with canvas over the footpath; or the house's own door.
          dressFront(b, rng, face, side, cz, width - 0.3, h, fh, wall, style.roofTrim, shop, india);
          // (A tree by the canvas grows out over the road rather than through it.)
          if (shop) out = Math.max(out, 0.6);
          if (!shop) groundFloor(b, glow, rng, face, side, cz, width - 0.6, wall, frame, style.litRate, style.window, style.windowLit);
          else {
            if (rng.chance(0.58)) {
              shopfront(b, glow, rng, face, side, cz, width - 1.2, pick(['#ffe2a8', '#fff3d6', '#ffd0a0']));
              pools.push(face - side * 1.6, cz, 2.6, 0);
            } else shutterDown(b, rng, face, side, cz, width - 1.2);
            awning(b, rng, face, side, 2.92, cz, width - 0.8, pick(style.awnings));
            if (style.neon) {
              const neon = pick(['#ff4fb0', '#4fd6ff', '#b46bff', '#ff8a3d', '#6bff9a']);
              glow.box(0.06, 0.08, width - 1.4, face - side * 0.08, 3.35, cz, neon);
              if (rng.chance(0.5)) glow.box(0.5, 1.6, 0.08, face - side * 0.5, 4.6, cz + (width / 2 - 0.8), neon);
              pools.push(face - side * 1.4, cz, 2.2, 0);
            }
            if (rng.chance(0.85)) {
              const sw = Math.min(width - 1, 4.4);
              const sh = Math.min(0.9, sw / 4.4);
              b.box(0.12, sh + 0.12, sw + 0.12, face - side * 0.045, 3.3 + sh / 2, cz, '#2a2a2e');
              sign(sw, sh, face - side * 0.12, 3.3 + sh / 2, cz, side);
            }
          }
          // Rooftop billboard on a frame.
          if (rng.chance(0.18) && width > 5.5) {
            const bx = cx - side * (depth / 2 - 0.8);
            for (const dz of [-1.8, 1.8]) b.box(0.15, 2.4, 0.15, bx, h + 1.2, cz + dz, '#3d3f44');
            b.box(0.15, 1.6, 6.2, bx + side * 0.05, h + 2.9, cz, '#3d3f44');
            sign(6, 1.5, bx - side * 0.05, h + 2.9, cz, side);
          }
        }
        z += width;
        fronts.push({ z0: from, z1: z, at: lotX + setback - out });
      }
      endWalls(b, glow, new Rng(seed * 31 + side + 7), row, side, style, india);
    }

    // Trees: small street trees, or big shady ones that reach over the footpath.
    let tz = openFrom + rng.range(2, 6);
    // Where the crowns hang over the footpath: from the high camera a person under one is hidden.
    const shade: Array<[number, number]> = [];
    while (tz < CHUNK_M - 1) {
      const tx = side * (half + CURB_W + WALK_W - 0.7);
      const wall = fronts.reduce((w, f) => (tz + 2.6 > f.z0 && tz - 2.6 < f.z1 ? Math.min(w, f.at) : w), lotX + 3);
      if (style.bigTrees) {
        byTheWall(b, glow, wall, tx - side * 0.6, () => canopyTree(b, rng, style.leaf, style.trunk, tx - side * 0.6, -tz, side, 1.2, india && rng.chance(0.3) ? 0.8 : 0));
        shade.push([tz, 3.4]);
        tz += rng.range(5, 8);
      } else {
        // Each city's own: planes in London, bare lit trees in a New York winter, and in Mumbai a mix.
        const kind = rng.next();
        const at = tz;
        byTheWall(b, glow, wall, tx, () => {
          if (style.furniture === 'london') planeTree(b, rng, tx, -at, side, 0.95);
          else if (style.furniture === 'ny') winterTree(b, glow, rng, tx, -at, 1.15, kind < 0.7);
          else if (kind < 0.34) mastTree(b, rng, tx, -at, 0.95);
          else if (kind < 0.56 && !style.outbreak) gulmohar(b, rng, tx, -at, side, 0.72);
          else if (kind < 0.7) palm(b, rng, tx, -at, side * -0.3);
          else canopyTree(b, rng, style.leaf, style.trunk, tx, -at, side, 0.62, rng.chance(0.2) ? 0.5 : 0);
        });
        shade.push([tz, 2.1]);
        tz += rng.range(7, 12);
      }
    }
    /** Moves a spot on the footpath out from under the crowns. */
    const outOfShade = (z: number): number => {
      for (const [t, r] of shade) if (z > t - r - 0.4 && z < t + r) z = t + r;
      return z;
    };
    /** How much footpath is clear from `z` to the next crown (or the end of the block). */
    const clearAfter = (z: number): number => {
      let lim = CHUNK_M - 1.5;
      for (const [t, r] of shade) if (t - r > z) lim = Math.min(lim, t - r - 0.4);
      return lim - z;
    };
    // Street lamp, with its head glowing and a pool of light below.
    const lampZ = side < 0 ? Math.max(4, openFrom) : 16;
    const lx = side * (half + CURB_W + 0.3);
    b.surface = Surf.None;
    b.cylinder(0.13, 0.9, lx, 0.45, -lampZ, '#34363b', 8, 0.11);
    b.cylinder(0.055, 5.1, lx, 3.4, -lampZ, '#44474d', 8, 0.08);
    b.tube([[lx, 5.9, -lampZ], [lx - side * 0.25, 6.12, -lampZ], [lx - side * 0.9, 6.14, -lampZ], [lx - side * 1.3, 6.02, -lampZ]], 0.045, '#44474d', 0, 6);
    b.rbox(0.72, 0.12, 0.3, lx - side * 1.5, 5.97, -lampZ, '#3a3d42', 0.05, 1, 0, 0, side * 0.06);
    b.surface = Surf.Generic;
    // The head, its halo and its pool share the lamp's seed, so they fail together.
    const ls = lampSeed(seed, side);
    glow.sway = ls;
    glow.box(0.52, 0.05, 0.22, lx - side * 1.5, 5.89, -lampZ, '#ffe2ae');
    glow.sway = 0;
    addHalo(lx - side * 1.5, 5.84, -lampZ, 1.25, 0x9c7a4e, ls);
    pools.push(lx - side * 1.5, -lampZ, 5.5, 1 + ls);

    // Street life on the footpath: parked scooters, people, and in Mumbai, parked taxis.
    b.lift = glow.lift = crowd.lift = WALK_H;
    let pz = Math.max(rng.range(1, 4), openFrom);
    while (pz < CHUNK_M - 1) {
      const px = side * (half + CURB_W + rng.range(0.5, 1.6));
      const r = rng.next();
      if (style.taxis && r < 0.18 && pz < CHUNK_M - 5) {
        parkedTaxi(b, side * (half + CURB_W + 1.1), -pz - 2, side);
        placer.reserve({ x: side * (half + CURB_W + 1.1), z: -pz - 2, hw: 0.95, hl: 2.15, yaw: 0 }, 'taxi');
        pz += 6;
        continue;
      }
      if (!india && r < 0.45) {
        streetFurniture(b, glow, rng, style.furniture, px, -pz, side);
      } else if (india && r < 0.38 && pz < CHUNK_M - 4) {
        // A neat row of scooters and bikes nosed in at the kerb, at an angle, leaning on their stands.
        const n = rng.int(2, 3);
        const kx = side * (half + CURB_W + 0.75);
        for (let i = 0; i < n; i++) twoWheeler(b, rng, kx, -pz - i * 0.85, side * 0.75 + Math.PI * (side > 0 ? 1 : 0) + rng.range(-0.08, 0.08), -side * 0.1);
        placer.reserve({ x: kx, z: -pz - (n - 1) * 0.425, hw: 0.9, hl: n * 0.425 + 0.3, yaw: 0 }, 'scooters');
        pz += n * 0.85 + 1;
        continue;
      } else if (style.outbreak) {
        // Nobody walks these streets any more: now and then a zombie shuffles on the footpath, in the open.
        pz = outOfShade(pz);
        if (pz < CHUNK_M - 1.5 && rng.chance(0.45)) {
          const walk = footpathZombie(crowd, rng, px, -pz, clearAfter(pz));
          // Nothing is left lying, and nothing has come down, where it stands or walks.
          placer.reserve({ x: px, z: -pz - walk / 2, hw: 0.4, hl: walk / 2 + 0.4, yaw: 0 }, 'zombie');
          pz += walk;
        }
      } else {
        const toward = rng.chance(0.5);
        // Walkers keep the stretch of footpath they pace up and down clear of the next thing placed,
        // and of the trees' crowns.
        pz = outOfShade(pz);
        const walk = pz < CHUNK_M - 1.5 ? streetPerson(crowd, rng, px, -pz, toward, india, clearAfter(pz)) : 0;
        pz += walk;
        // Some stand under umbrellas when it rains in Mumbai.
        if (style.taxis && rng.chance(0.5) && walk === 0) {
          b.cylinder(0.02, 0.9, px + 0.2, 1.75, -pz, '#2a2a2e');
          b.cylinder(0.7, 0.22, px + 0.2, 2.2, -pz, pick(['#1c1c20', '#2b4a8a', '#7a1f2b']), 8, 0.05);
        }
      }
      pz += rng.range(2.5, 6);
    }
    b.lift = glow.lift = crowd.lift = 0;

    // Electric pole with sagging wires that run on to the next block; birds sit on some.
    if (india && !bridge && side === (style.flyover ? -1 : 1)) {
      const px = side * (half + CURB_W + WALK_W - 0.25);
      b.cylinder(0.13, 8.6, px, 4.3, -10, '#5b5650', 6, 0.1);
      b.box(0.12, 0.12, 1.6, px, 8.1, -10, '#4a4640', 0, Math.PI / 2, 0);
      for (const off of [-0.65, 0, 0.65]) b.box(0.08, 0.14, 0.08, px + off, 8.25, -10, '#d9d4c8');
      const sag = 0.85;
      for (const off of [-0.65, 0, 0.65]) {
        for (let z0 = 0; z0 < CHUNK_M; z0 += 2) {
          const yAt = (z: number): number => {
            const d = Math.abs(((z - 10 + 36) % 24) - 12);
            const u = 1 - d / 12;
            return 8.2 - sag * (2 * u - u * u) * (1 - Math.abs(off) * 0.2);
          };
          const y0 = yAt(z0);
          const y1 = yAt(z0 + 2);
          // Wires swing in the shared wind (sway 2: pinned at the poles); birds ride them.
          b.sway = 2;
          b.box(0.03, 0.03, 2.02, px + off, (y0 + y1) / 2, -z0 - 1, '#1c1c1f', Math.atan2(y1 - y0, 2), 0, 0);
          if (off === 0 && z0 % 6 === 2 && rng.chance(0.3)) {
            b.box(0.14, 0.16, 0.24, px, (y0 + y1) / 2 + 0.11, -z0 - 1, '#26262a');
            b.box(0.09, 0.08, 0.1, px, (y0 + y1) / 2 + 0.22, -z0 - 0.9, '#26262a');
          }
          b.sway = 0;
        }
      }
    }

    // Flyover under construction: concrete pillars and a deck, half built.
    if (style.flyover && side === 1) {
      const fx = side * (lotX - 0.2);
      for (const pz2 of [4, 16]) {
        b.box(1.4, 8, 1.4, fx, 4, -pz2, '#b7b2aa');
        b.box(3.26, 0.8, 2, fx - side * 0.6, 8.2, -pz2, '#aaa49b');
        // Blue and white construction hoarding around the base.
        for (let i = 0; i < 4; i++) b.box(0.08, 1.8, 0.9, fx - side * 1.2, 0.9, -pz2 - 1.4 + i * 0.95, i % 2 ? '#e9eef2' : '#2d5fa8');
      }
      if (seed % 2 === 0) b.box(4.5, 1.1, CHUNK_M, fx - side * 0.6, 9.1, -CHUNK_M / 2, '#bdb8ae');
    }
  }

  // Festival bunting strung across the road on some blocks; it flutters in the breeze.
  if (india && rng.chance(0.3)) {
    const bz = -rng.range(6, 18);
    const span = roadW + (CURB_W + 0.4) * 2;
    const n = Math.floor(span / 0.55);
    const cols = ['#e0412c', '#f2c230', '#2f9e74', '#3f7fd0', '#f07a1a', '#d94f9c'];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = -span / 2 + t * span;
      const y = 6.4 - Math.sin(t * Math.PI) * 0.9;
      b.box(0.56, 0.02, 0.02, x, y + 0.02, bz, '#2a2a2e');
      b.sway = 1;
      const tri = new THREE.BufferGeometry();
      tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.22, 0, 0, 0.22, 0, 0, 0, -0.42, 0]), 3));
      tri.computeVertexNormals();
      b.add(tri, cols[i % cols.length]!, x, y, bz);
      const back = tri.clone();
      back.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0.22, 0, 0, -0.22, 0, 0, 0, -0.42, 0]), 3));
      back.computeVertexNormals();
      b.add(back, cols[i % cols.length]!, x, y, bz);
      b.sway = 0;
    }
  }

  // Distant hills behind the city.
  if (style.hills) {
    for (const side of [-1, 1] as const) {
      const hx = side * (lotX + rng.range(42, 60));
      farHill(b, rng, hx, -rng.range(4, 20));
    }
  }

  if (railway) {
    railOverbridge(b, glow, half, lotX, style.litRate > 0.3 || style.litRate === 0.12, pools, new Rng(seed + 17));
  }
  if (style.outbreak) outbreakProps(b, glow, rng, 'city', half + CURB_W, half + CURB_W + WALK_W, style.litRate < 0.3, pools, placer);
  hook?.build(kit());

  const poolGeo = new THREE.BufferGeometry();
  if (pools.length || haloParts.length) {
    const quads = new GeoBuilder();
    takeHalos(quads);
    for (let i = 0; i < pools.length; i += 4) {
      const r = pools[i + 2]!;
      const g = new THREE.PlaneGeometry(r * 2, r * 2);
      g.rotateX(-Math.PI / 2);
      // A warm flag above 1 is a street lamp's pool, carrying its seed.
      quads.sway = pools[i + 3]! > 1 ? pools[i + 3]! - 1 : 0;
      quads.add(g, pools[i + 3] ? '#ffcf8a' : '#ffb36b', pools[i]!, 0.2, pools[i + 1]!);
      quads.sway = 0;
      // On a wet night a street lamp also lies on the road as a long streak turned towards the
      // viewer as it is drawn, the way light glances off wet asphalt. Flagged 2 + seed: shown only as wet as the
      // road is (lamps.ts, uWet), and failing with its lamp.
      if (pools[i + 3]! > 1) {
        const st = new THREE.PlaneGeometry(STREAK.w, STREAK.len);
        st.rotateX(-Math.PI / 2);
        quads.sway = 2 + (pools[i + 3]! - 1);
        quads.add(st, '#ffd9a0', pools[i]!, 0.05, pools[i + 1]!);
        // The light falling through dusty air: a soft cone from the head to the pool.
        quads.sway = pools[i + 3]! - 1;
        quads.add(lampCone(), '#ffd9a0', pools[i]!, 0, pools[i + 1]!);
        quads.sway = 0;
      }
    }
    return { verge: vergeOf(style.terrain), main: b.build(true), glow: glow.build(), pools: quads.build(), signs: signs.build(), water: takeWater(), crowd: crowd.build(), fires: takeFires() };
  }
  return { verge: 'footpath', main: b.build(true), glow: glow.build(), pools: poolGeo, signs: signs.build(), water: takeWater(), crowd: crowd.build(), fires: takeFires() };
}

/**
 * A Mumbai railway bridge over the street: riveted steel girders on stone piers at the kerb, two
 * tracks under the overhead wires, and a local train standing on it (cream coaches, a maroon band,
 * doors open), its ends lost behind the buildings either side, as they are at Dadar or Sion.
 */
function railOverbridge(b: GeoBuilder, glow: GeoBuilder, half: number, lotX: number, night: boolean, pools: number[], rng: Rng): void {
  const z = -3.2;
  const y = 6.6;
  const w = 2 * (lotX + 6);
  // Piers: black basalt blocks with a lighter cap, at the kerb on both sides.
  for (const s of [-1, 1]) {
    const px = s * (half + CURB_W + 0.75);
    b.box(1.0, y, 4.6, px, y / 2, z, '#3f3c38');
    b.box(1.2, 0.35, 4.9, px, y - 0.1, z, '#6b665e');
    b.box(1.05, 0.6, 4.7, px, 0.3, z, '#2f2d2a');
    // Posters pasted on the piers.
    b.box(0.03, 0.9, 0.7, px - s * 0.52, 1.8, z + 0.9, rng.chance(0.5) ? '#d8b04a' : '#c8543a');
  }
  // Girders: two deep plate girders with stiffeners, painted a weathered green-grey.
  for (const dz of [-2.1, 2.1]) {
    b.box(w, 1.5, 0.25, 0, y + 0.75, z + dz, '#4d5a52');
    b.box(w, 0.12, 0.45, 0, y + 1.5, z + dz, '#3f4a44');
    b.box(w, 0.12, 0.45, 0, y + 0.02, z + dz, '#3f4a44');
    for (let x = -w / 2 + 0.8; x < w / 2; x += 1.6) b.box(0.08, 1.5, 0.32, x, y + 0.75, z + dz, '#43504a');
  }
  b.box(w, 0.35, 4.2, 0, y + 0.1, z, '#2e3330');
  // Rust streaks and soot under the deck, over the road.
  b.box(2 * half, 0.04, 3.6, 0, y - 0.07, z, '#1f2220');
  // Two tracks on ballast.
  for (const dz of [-0.95, 0.95]) {
    b.box(w, 0.25, 1.6, 0, y + 0.35, z + dz, '#5a5650');
    for (const r of [-0.4, 0.4]) b.box(w, 0.1, 0.07, 0, y + 0.52, z + dz + r, '#9aa0a4');
  }
  // Overhead wire masts and the wires.
  for (const s of [-1, 1]) {
    const mx = s * (half + CURB_W + 0.75);
    b.box(0.22, 5.4, 0.22, mx, y + 3.0, z - 2.5, '#6f777c');
    b.box(0.12, 0.12, 2.8, mx, y + 5.4, z - 1.2, '#6f777c');
  }
  for (const dz of [-0.95, 0.95]) b.box(w, 0.03, 0.03, 0, y + 5.2, z + dz, '#2a2d30');
  // The local on the near track: three coaches across the whole street.
  const tz = z + 0.95;
  for (let c = -1; c <= 1; c++) {
    const cx = c * 20.4;
    b.box(20, 3.3, 3.2, cx, y + 2.25, tz, '#e6e1d6');
    b.box(20.02, 0.48, 3.22, cx, y + 1.05, tz, '#6a2340');
    b.box(20.02, 0.16, 3.22, cx, y + 3.55, tz, '#8a8d92');
    b.box(19.6, 0.3, 2.8, cx, y + 3.95, tz, '#b4b1aa');
    for (let d = 0; d < 6; d++) {
      const dx = cx - 8.6 + d * 3.44;
      if (d === 0 || d === 3 || d === 5) {
        b.box(1.3, 2.4, 3.24, dx, y + 1.95, tz, '#24272b');
        if (night && (d + c) % 2 === 0) glow.box(0.8, 0.9, 3.26, dx, y + 2.55, tz, '#ffe6b0');
      } else {
        b.box(1.8, 0.9, 3.24, dx, y + 2.65, tz, '#3a4652');
      }
    }
  }
  b.box(1.0, 1.3, 0.08, -4, y + 4.6, tz, '#2a2d30', 0, 0, 0.5);
  // A lamp under the bridge and its pool on the road.
  glow.box(0.6, 0.12, 0.3, 0, y - 0.15, z, '#ffe2a8');
  if (night) {
    pools.push(0, z, 4, 1);
    addHalo(0, y - 0.3, z, 0.8, 0xffcf8a);
  }
}

/** A sight's own block: its geometry, pools and haloes, and its water. */
function assembleBlock(b: GeoBuilder, glow: GeoBuilder, signs: GeoBuilder, pools: number[], crowd: CrowdBuilder, verge: Verge): BlockGeometry {
  const quads = new GeoBuilder();
  takeHalos(quads);
  for (let i = 0; i < pools.length; i += 4) {
    const r = pools[i + 2]!;
    const g = new THREE.PlaneGeometry(r * 2, r * 2);
    g.rotateX(-Math.PI / 2);
    quads.sway = pools[i + 3]! > 1 ? pools[i + 3]! - 1 : 0;
    quads.add(g, pools[i + 3] ? '#ffcf8a' : '#ffb36b', pools[i]!, 0.2, pools[i + 1]!);
  }
  quads.sway = 0;
  return { verge, main: b.build(true), glow: glow.build(), pools: quads.build(), signs: signs.build(), water: takeWater(), crowd: crowd.build(), fires: takeFires() };
}

/** A lakefront: a promenade railing, benches, and water out to the hills. */
function buildLakeside(b: GeoBuilder, glow: GeoBuilder, rng: Rng, style: CityStyle, lotX: number, pools: number[]): void {
  const side = -1;
  b.box(1.4, 0.16, CHUNK_M, side * (lotX + 0.7), 0.08, -CHUNK_M / 2, style.footpath);
  // The ground plane sits just below 0, so water sits just above it.
  waterParts.push(waterStrip(side * (lotX + 1.7), side * (lotX + 62), 0, -CHUNK_M, 0.01, '#3f7a8f', false));
  // Low stone edge, then railing posts every 2 m.
  b.box(0.35, 0.5, CHUNK_M, side * (lotX + 1.55), 0.25, -CHUNK_M / 2, '#c9c1ad');
  for (let z = 1; z < CHUNK_M; z += 2) b.box(0.08, 0.9, 0.08, side * (lotX + 1.55), 0.95, -z, '#3d3f44');
  b.box(0.06, 0.06, CHUNK_M, side * (lotX + 1.55), 1.35, -CHUNK_M / 2, '#3d3f44');
  // Benches and a few people looking at the water.
  b.lift = WALK_H;
  for (const bz of [6, 18]) {
    b.box(0.5, 0.1, 1.6, side * (lotX + 0.9), 0.55, -bz, '#7a5a3c');
    b.box(0.1, 0.5, 1.6, side * (lotX + 0.62), 0.8, -bz, '#7a5a3c');
    if (rng.chance(0.6)) benchSitter(b, rng, side * (lotX + 0.88), -bz + 0.3, side);
  }
  b.lift = 0;
  // A small temple shrine on some lakefronts.
  if (rng.chance(0.3)) {
    const tx = side * (lotX + 8);
    b.box(3, 0.6, 3, tx, -0.0, -12, '#d9cfb8');
    b.box(2, 2.2, 2, tx, 1.4, -12, '#f1e7cf');
    b.cylinder(1.2, 2.2, tx, 3.6, -12, '#e8893a', 6, 0.1);
    glow.box(0.6, 1.2, 0.05, tx + 0.0, 1.2, -10.98, '#ffcf7a');
    pools.push(tx, -10.5, 2.2, 0);
  }
  void style;
}

/**
 * A city's landmark filling one side of the block. Original buildings in each city's style:
 * a Gothic railway terminus (Mumbai), a granite colonnade with a dome (Bangalore),
 * a Gothic clock tower (London). Returns the length of block used.
 */
function buildLandmark(b: GeoBuilder, glow: GeoBuilder, style: CityStyle, lotX: number, side: number): number {
  const set = 2.5;
  const face = side * (lotX + set);
  const lit = style.windowLit;
  const L = CHUNK_M;
  const cz = -L / 2;
  // A forecourt in front.
  b.box(set, 0.05, L, side * (lotX + set / 2), 0.03, cz, '#a8a090');
  if (style.landmark === 'terminus') {
    // After Mumbai's Victoria Terminus (CST): Venetian Gothic in warm sandstone banded with grey
    // basalt, pointed arches and rose windows, a crowd of spired turrets on the roofline, and
    // over the middle the great ribbed stone dome with the figure of Progress on top.
    const depth = 16;
    const cx = face + side * (depth / 2);
    const h = 13;
    const sand = '#d8bb8c';
    const grey = '#7d8590';
    b.box(depth, h, L - 1, cx, h / 2, cz, sand);
    // Grey stone bands and a cornice, and pointed Gothic windows on three floors, each under a
    // little hood, with the arcade's dark arches at the foot.
    for (const y of [4.2, 8.6, h]) b.box(depth + 0.2, 0.35, L - 0.8, cx, y, cz, grey);
    for (let f = 0; f < 3; f++) {
      for (let i = 0; i < 8; i++) {
        const wz = -(1.8 + i * ((L - 3.6) / 7));
        if (Math.abs(wz - cz) < 3.6) continue;
        const y = f * 4.3 + 1.9;
        if (f === 0) {
          b.box(0.1, 3, 1.5, face - side * 0.02, 1.5, wz, '#3a2e28');
          b.box(0.14, 0.75, 0.75, face - side * 0.03, 3.05, wz, '#3a2e28', Math.PI / 4, 0, 0);
          continue;
        }
        if ((i + f) % 3 === 0) glow.box(0.1, 1.9, 0.9, face - side * 0.02, y, wz, lit);
        else b.box(0.1, 1.9, 0.9, face - side * 0.02, y, wz, style.window);
        b.box(0.12, 0.55, 0.55, face - side * 0.03, y + 1.1, wz, '#9a4e36', Math.PI / 4, 0, 0);
        b.box(0.16, 0.12, 1.2, face - side * 0.06, y - 1.05, wz, grey);
      }
    }
    // Gables over the side bays, each with a rose window.
    for (const gz of [-4.2, -(L - 4.2)]) {
      b.add(new THREE.CylinderGeometry(0, 3.4, 3.4, 4, 1).rotateY(Math.PI / 4).scale(0.25, 1, 1), sand, face + side * 0.4, h + 1.7, gz);
      glow.add(new THREE.CylinderGeometry(0.75, 0.75, 0.1, 14), '#ffd8a0', face - side * 0.05, h - 1.6, gz, 0, 0, Math.PI / 2);
      b.add(new THREE.TorusGeometry(0.85, 0.12, 4, 14), grey, face - side * 0.08, h - 1.6, gz, 0, Math.PI / 2, 0);
    }
    // Turrets along the roofline, each a little spire; bigger ones at the corners.
    for (let k = 0; k < 7; k++) {
      const tz = -(1 + k * ((L - 2) / 6));
      if (Math.abs(tz - cz) < 4) continue;
      const big = k === 0 || k === 6;
      const r = big ? 1.1 : 0.45;
      const th = big ? h + 4 : h + 1.6;
      b.cylinder(r, th, face + side * (big ? 1 : 0.3), th / 2, tz, big ? '#d0b486' : sand, 8);
      b.add(new THREE.ConeGeometry(r * 1.2, big ? 3.6 : 2, 8), big ? '#5e6e5a' : grey, face + side * (big ? 1 : 0.3), th + (big ? 1.8 : 1), tz);
    }
    // The central block, stepped forward, with a great pointed window and a clock.
    const tx = face + side * 4.2;
    b.box(8.4, h + 6, 8, tx, (h + 6) / 2, cz, '#d4b888');
    for (const y of [4.2, 8.6, h, h + 6]) b.box(8.7, 0.4, 8.3, tx, y, cz, grey);
    glow.box(0.12, 5, 2.4, face - side * 0.1, 7.6, cz, '#ffd8a0');
    b.box(0.14, 1.2, 1.2, face - side * 0.11, 10.1, cz, '#9a4e36', Math.PI / 4, 0, 0);
    b.add(new THREE.CylinderGeometry(1.3, 1.3, 0.12, 16), '#efe6cc', face - side * 0.08, h + 3.6, cz, 0, 0, Math.PI / 2);
    glow.add(new THREE.CylinderGeometry(1.1, 1.1, 0.14, 16), '#fff2c8', face - side * 0.1, h + 3.6, cz, 0, 0, Math.PI / 2);
    b.box(0.08, 0.9, 0.12, face - side * 0.18, h + 3.9, cz, '#2a2420');
    // The octagonal drum, ringed with lit lancet windows, and the ribbed dome over it.
    const dy = h + 6;
    b.add(new THREE.CylinderGeometry(3.6, 3.8, 3, 8), sand, tx, dy + 1.5, cz);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      glow.box(0.7, 1.8, 0.08, tx + Math.sin(a) * 3.55, dy + 1.6, cz + Math.cos(a) * 3.55, lit, 0, a, 0);
      b.add(new THREE.ConeGeometry(0.3, 1.6, 6), grey, tx + Math.sin(a - Math.PI / 8) * 3.9, dy + 3.6, cz + Math.cos(a - Math.PI / 8) * 3.9);
    }
    b.ellipsoid(3.6, 4.8, 3.6, tx, dy + 3, cz, '#9c9a8c', 16);
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const e = Math.PI / 4;
      const tan = new THREE.Vector3(-3.6 * Math.sin(e) * Math.sin(a), 4.8 * Math.cos(e), -3.6 * Math.sin(e) * Math.cos(a)).normalize();
      const rib = new THREE.BoxGeometry(0.22, 4.6, 0.22).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, tan));
      b.add(rib, '#c8c0a8', tx + Math.sin(a) * 3.6 * Math.cos(e) * 1.02, dy + 3 + 4.8 * Math.sin(e) * 1.02, cz + Math.cos(a) * 3.6 * Math.cos(e) * 1.02);
    }
    // The figure of Progress on the lantern, a torch held high.
    b.cylinder(0.6, 1.2, tx, dy + 8.2, cz, '#c8c0a8', 8);
    b.box(0.5, 1.6, 0.4, tx, dy + 9.6, cz, '#6a5e4a');
    b.ellipsoid(0.2, 0.24, 0.2, tx, dy + 10.6, cz, '#6a5e4a', 8);
    b.box(0.12, 1.2, 0.12, tx + 0.3, dy + 10.9, cz, '#6a5e4a', 0, 0, -0.2);
    glow.blob(0.18, tx + 0.42, dy + 11.6, cz, '#ffcf7a');
    // The arched entrance under a canopy, the gate piers with their stone lion and tiger.
    b.box(0.2, 4.2, 5, face - side * 0.05, 2.1, cz, '#3a2e28');
    glow.box(0.12, 3.2, 4, face - side * 0.12, 1.6, cz, '#ffdca0');
    for (const pz of [cz - 3.3, cz + 3.3]) {
      b.box(1.2, 2.6, 1.2, face - side * 1.6, 1.3, pz, sand);
      b.ellipsoid(0.38, 0.4, 0.75, face - side * 1.6, 2.95, pz, '#8a7a62', 8);
      b.ellipsoid(0.22, 0.24, 0.24, face - side * 1.6, 3.25, pz + 0.55, '#8a7a62', 8);
    }
    return L;
  }
  if (style.landmark === 'colonnade') {
    const depth = 14;
    const cx = face + side * (2 + depth / 2);
    const h = 13;
    const stone = '#c4bcae';
    // Podium steps, the hall, a row of columns and the pediment over them.
    for (let i = 0; i < 3; i++) b.box(3 - i * 0.7, 0.35 * (i + 1), L - 4 - i, face + side * (1.5 - i * 0.35), 0.17 * (i + 1), cz, '#b0a898');
    b.box(depth, h, L - 2, cx, h / 2, cz, stone);
    b.box(depth + 0.3, 0.5, L - 1.6, cx, h, cz, '#d8d0c2');
    for (let i = 0; i < 10; i++) {
      const z0 = -(3 + i * ((L - 6) / 9));
      b.cylinder(0.42, h - 2, face + side * 1.4, (h - 2) / 2 + 1, z0, '#ddd6c8', 10);
    }
    b.box(2.6, 0.6, L - 4, face + side * 1.4, h - 0.7, cz, '#d8d0c2');
    for (const s2 of [-1, 1]) b.box(2.6, 0.5, (L - 4) / 2 + 0.6, face + side * 1.4, h + 0.9, cz + s2 * ((L - 4) / 4 - 0.2), '#d8d0c2', s2 * 0.24, 0, 0);
    // Tall windows behind the columns.
    for (let i = 0; i < 9; i++) {
      const z0 = -(4 + i * ((L - 8) / 8));
      if ((i * 7) % 5 === 0) glow.box(0.1, 3.4, 1.2, face + side * 2.95, 5.5, z0, lit);
      else b.box(0.1, 3.4, 1.2, face + side * 2.95, 5.5, z0, '#3a4048');
    }
    // The dome on its drum, a lantern and a flag.
    b.cylinder(4, 3.5, cx, h + 1.8, cz, stone, 14);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      b.box(0.3, 3, 0.3, cx + Math.cos(a) * 4.05, h + 1.8, cz + Math.sin(a) * 4.05, '#ddd6c8');
    }
    b.add(new THREE.SphereGeometry(4, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#b8b0a0', cx, h + 3.5, cz);
    b.cylinder(0.8, 1.6, cx, h + 8.2, cz, '#ddd6c8', 8);
    b.cylinder(0.08, 4, cx, h + 10.8, cz, '#8a8e96', 6);
    b.box(0.04, 1.1, 1.7, cx, h + 12.1, cz - 0.85, '#e07a2a');
    b.box(0.045, 0.37, 1.7, cx, h + 12.1, cz - 0.85, '#f4f2ee');
    b.box(0.04, 0.37, 1.7, cx, h + 11.6, cz - 0.85, '#2f8a4a');
    // Lawns either side of the steps.
    for (const z0 of [-1.2, -(L - 1.2)]) b.box(2.4, 0.06, 2, side * (lotX + 1.2), 0.04, z0, '#4f8a3e');
    return L;
  }
  // London: a Gothic clock tower beside a long, ribbed hall.
  const stone = '#cdb98a';
  const hallD = 12;
  const hallH = 14;
  b.box(hallD, hallH, L - 9, face + side * (hallD / 2), hallH / 2, -(9 + (L - 9) / 2), stone);
  for (let i = 0; i < 9; i++) {
    const z0 = -(9.6 + i * ((L - 10.6) / 8));
    b.box(0.35, hallH + 1.2, 0.35, face - side * 0.1, (hallH + 1.2) / 2, z0, '#bba878');
    for (const y of [3, 7, 11]) {
      if ((i + y) % 4 === 0) glow.box(0.1, 2.4, 1.1, face - side * 0.02, y, z0 - 0.75, lit);
      else b.box(0.1, 2.4, 1.1, face - side * 0.02, y, z0 - 0.75, '#3a4048');
    }
  }
  b.box(hallD, 1.4, L - 9, face + side * (hallD / 2), hallH + 0.7, -(9 + (L - 9) / 2), '#5a6068', 0, 0, 0);
  const tx = face + side * 4;
  const tz = -4.5;
  const th = 34;
  b.box(6, th, 6, tx, th / 2, tz, stone);
  for (const dx of [-2.6, 2.6]) for (const dz of [-2.6, 2.6]) b.box(0.5, th + 1, 0.5, tx + dx, (th + 1) / 2, tz + dz, '#bba878');
  for (let y = 6; y < th - 4; y += 7) b.box(6.2, 0.35, 6.2, tx, y, tz, '#bba878');
  // Tall Gothic panels and lancet windows up every face.
  for (const [nx, nz] of [[-side, 0], [side, 0], [0, 1], [0, -1]] as const) {
    for (const k of [-1.6, 0, 1.6]) {
      const px = tx + nx * 3.02 + (nz ? k : 0);
      const pz = tz + nz * 3.02 + (nx ? k : 0);
      b.box(nx ? 0.06 : 0.7, th - 8, nz ? 0.06 : 0.7, px, (th - 8) / 2 + 3, pz, '#a8966a');
      for (let y = 8; y < th - 4; y += 7) b.box(nx ? 0.08 : 0.35, 2.2, nz ? 0.08 : 0.35, px + nx * 0.02, y + 2.2, pz + nz * 0.02, '#3a4048');
    }
  }
  // The clock stage: a face on every side, lit at night.
  b.box(7, 7, 7, tx, th + 3.5, tz, '#c8b480');
  for (const [nx, nz, ry] of [[1, 0, 0], [-1, 0, 0], [0, 1, Math.PI / 2], [0, -1, Math.PI / 2]] as const) {
    const fx = tx + nx * 3.52;
    const fz = tz + nz * 3.52;
    b.add(new THREE.CylinderGeometry(2.6, 2.6, 0.1, 20), '#2a2a2e', fx, th + 3.5, fz, ry === 0 ? 0 : Math.PI / 2, 0, ry === 0 ? Math.PI / 2 : 0);
    glow.add(new THREE.CylinderGeometry(2.3, 2.3, 0.12, 20), '#fff4d8', fx + nx * 0.02, th + 3.5, fz + nz * 0.02, ry === 0 ? 0 : Math.PI / 2, 0, ry === 0 ? Math.PI / 2 : 0);
    b.box(nx ? 0.08 : 0.15, 1.8, nz ? 0.08 : 0.15, fx + nx * 0.1, th + 4.1, fz + nz * 0.1, '#1a1a1c');
    b.box(nx ? 0.08 : 1.3, nx ? 0.15 : 0.15, nz ? 0.08 : 0.15, fx + nx * 0.1, th + 3.5, fz + nz * 0.1, '#1a1a1c');
  }
  // Belfry and the tall pointed spire.
  b.box(6, 4, 6, tx, th + 9, tz, '#bba878');
  b.add(new THREE.ConeGeometry(4.4, 10, 4, 1).rotateY(Math.PI / 4), '#4a5058', tx, th + 16, tz);
  b.cylinder(0.12, 3, tx, th + 22, tz, '#c8a040', 6);
  // Railings and a lamp on the pavement in front.
  b.box(0.08, 1.1, L - 2, side * (lotX + 0.4), 0.55, -L / 2, '#1e2a24');
  return L;
}

/** New York: an elevated railway over the footpath, steel columns and a riveted deck. */
function elevatedTrack(b: GeoBuilder, glow: GeoBuilder, x: number, side: number): void {
  const deckY = 7;
  const steel = '#3e4a44';
  for (let z = 2; z < CHUNK_M; z += 6) {
    for (const dx of [-1.4, 1.4]) b.box(0.4, deckY, 0.4, x + dx, deckY / 2, -z, steel);
    b.box(3.4, 0.5, 0.5, x, deckY - 0.3, -z, steel);
    // Diagonal braces.
    for (const dx of [-1, 1]) b.box(0.15, 2, 0.15, x + dx * 1.1, deckY - 1.3, -z, steel, 0, 0, dx * 0.6);
  }
  for (const dx of [-1.55, 1.55]) {
    b.box(0.3, 1.1, CHUNK_M, x + dx, deckY + 0.2, -CHUNK_M / 2, '#4a564f');
    for (let z = 0.5; z < CHUNK_M; z += 1) b.box(0.05, 0.05, 0.05, x + dx + Math.sign(dx) * 0.17, deckY + 0.5, -z, '#2a3430');
  }
  b.box(3.4, 0.25, CHUNK_M, x, deckY + 0.3, -CHUNK_M / 2, '#2e3632');
  for (const dx of [-0.7, 0.7]) b.box(0.1, 0.1, CHUNK_M, x + dx, deckY + 0.5, -CHUNK_M / 2, '#8a8e96');
  // Station lamps under the deck.
  for (let z = 5; z < CHUNK_M; z += 6) glow.box(0.5, 0.12, 0.5, x, deckY - 0.6, -z, '#ffe0a0');
  void side;
}

function pick<T>(rng: Rng, arr: T[]): T {
  return arr[rng.int(0, arr.length)]!;
}

/** Road surface texture for one block: worn asphalt, patches, lane dashes, edge lines. */
/** A puddle on a road tile, in canvas pixels: centre and radii. */
export type Puddle = [x: number, y: number, rx: number, ry: number];

/**
 * One road tile. Worn tar, patch repairs, cracks, oil, faded paint. When `puddles` is given the tile
 * also gets rain puddles, and their spots are pushed into it so a shine map can match them.
 */
export function roadTexture(laneCount: number, roadW: number, zebra: boolean, seed: number, busLane = false, puddles?: Puddle[], tar = '#4b4751', city: 'india' | 'ny' | 'london' = 'india'): HTMLCanvasElement {
  const pxPerM = 28;
  const c = document.createElement('canvas');
  c.width = Math.round(roadW * pxPerM);
  c.height = Math.round(CHUNK_M * pxPerM);
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  const rng = new Rng(seed);
  const m = (v: number): number => v * pxPerM;
  ctx.fillStyle = tar;
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 9000 * (roadW / 9); i++) {
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(rng.range(0, c.width), rng.range(0, c.height), 1.5, 1.5);
  }
  if (city === 'london') {
    // Trenches dug for pipes and filled again: long straight strips along the road, and one across it.
    for (let i = 0; i < 3; i++) {
      const [x, w] = [rng.range(m(0.8), c.width - m(1.6)), m(rng.range(0.35, 0.6))];
      const [y, h] = [rng.range(0, c.height * 0.5), m(rng.range(6, 14))];
      ctx.fillStyle = i % 2 ? 'rgba(24,25,30,0.34)' : 'rgba(150,146,140,0.16)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(14,14,18,0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
    }
    const y = rng.range(m(2), c.height - m(2));
    ctx.fillStyle = 'rgba(24,25,30,0.3)';
    ctx.fillRect(0, y, c.width * rng.range(0.4, 1), m(0.5));
  } else if (city === 'ny') {
    // Black sealant poured along the cracks, and a steel plate over a hole in the street.
    ctx.strokeStyle = 'rgba(12,12,16,0.62)';
    ctx.lineCap = ctx.lineJoin = 'round';
    for (let i = 0; i < 6; i++) {
      let [x, y] = [rng.range(0, c.width), rng.range(0, c.height)];
      const along = i % 2 ? 1 : 0;
      ctx.lineWidth = m(rng.range(0.05, 0.09));
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 14; k++) {
        x += m(along ? rng.range(-0.12, 0.12) : rng.range(0.25, 0.5));
        y += m(along ? rng.range(0.3, 0.6) : rng.range(-0.12, 0.12));
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    if (rng.chance(0.6)) {
      const [x, y, w, h] = [rng.range(m(0.8), c.width - m(2.6)), rng.range(m(1), c.height - m(4)), m(1.5), m(2.4)];
      ctx.fillStyle = '#5a5552';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(120,74,44,0.35)';
      for (let k = 0; k < 26; k++) ctx.fillRect(x + rng.range(0, w - 8), y + rng.range(0, h - 8), rng.range(4, 16), rng.range(3, 10));
      ctx.strokeStyle = 'rgba(16,16,20,0.7)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);
    }
  } else for (let i = 0; i < 4; i++) {
    ctx.fillStyle = 'rgba(25,25,30,0.3)';
    ctx.fillRect(rng.range(0, c.width - m(3)), rng.range(0, c.height - m(3)), m(rng.range(1.2, 3.2)), m(rng.range(1, 3)));
  }
  // Patch repairs: squares of newer, darker tar with a lighter seam.
  if (city === 'india') for (let i = 0; i < 2; i++) {
    if (!rng.chance(0.7)) continue;
    const pw = m(rng.range(1.2, 2.6));
    const ph = m(rng.range(1.4, 3.4));
    const px = rng.range(m(0.6), c.width - pw - m(0.6));
    const py = rng.range(0, c.height - ph);
    ctx.fillStyle = 'rgba(30,31,36,0.3)';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(120,118,112,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
  }
  // Cracks: thin branching lines.
  ctx.strokeStyle = 'rgba(18,18,22,0.55)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    let x = rng.range(0, c.width);
    let y = rng.range(0, c.height);
    let a = rng.range(0, Math.PI * 2);
    ctx.lineWidth = rng.range(1, 2.2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = rng.int(5, 11);
    for (let k = 0; k < steps; k++) {
      a += rng.range(-0.7, 0.7);
      x += Math.cos(a) * m(0.3);
      y += Math.sin(a) * m(0.3);
      ctx.lineTo(x, y);
      if (rng.chance(0.2)) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a + 1.2) * m(0.35), y + Math.sin(a + 1.2) * m(0.35));
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }
  // Oil drips: long faint smears down the middle of each lane. Round dark spots read as potholes
  // from the chase eye, so they are stretched along the lane and kept light.
  const laneW = roadW / laneCount;
  for (let i = 0; i < laneCount * 2; i++) {
    const ox = m((rng.int(0, laneCount - 1) + 0.5) * laneW + rng.range(-0.4, 0.4));
    const oy = rng.range(0, c.height);
    const r = m(rng.range(0.2, 0.5));
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(0.55, 2.4);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, 'rgba(12,10,16,0.24)');
    g.addColorStop(1, 'rgba(12,10,16,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  if (busLane) {
    // London-style red bus lane on the left, with BUS painted on it.
    ctx.fillStyle = 'rgba(186,58,48,0.6)';
    ctx.fillRect(m(0.3), 0, m(laneW - 0.3), c.height);
    ctx.save();
    ctx.fillStyle = 'rgba(236,231,218,0.85)';
    ctx.font = `900 ${Math.round(m(1.1))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.translate(m(laneW / 2), m(CHUNK_M * 0.25));
    ctx.scale(1, 2.2);
    ctx.fillText('BUS', 0, 0);
    ctx.restore();
  }
  for (let lane = 0; lane < laneCount; lane++) {
    const cx = m((lane + 0.5) * laneW);
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(cx - m(0.85), 0, m(0.35), c.height);
    ctx.fillRect(cx + m(0.5), 0, m(0.35), c.height);
    ctx.fillStyle = 'rgba(10,10,12,0.25)';
    if (city === 'india') for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + m(rng.range(-0.3, 0.3)), rng.range(0, c.height), m(0.3), m(0.5), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // A manhole cover now and then.
  if (rng.chance(0.6)) {
    const mx = m(rng.range(1, roadW - 1));
    const my = rng.range(m(2), c.height - m(2));
    ctx.fillStyle = '#2e2f33';
    ctx.beginPath();
    ctx.arc(mx, my, m(0.42), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    for (let r = 0.12; r < 0.4; r += 0.1) {
      ctx.beginPath();
      ctx.arc(mx, my, m(r), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Tyre-darkened tar seams and oil spots.
  if (city === 'india') for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(15,15,18,0.18)';
    ctx.beginPath();
    ctx.ellipse(rng.range(0, c.width), rng.range(0, c.height), m(rng.range(0.2, 0.5)), m(rng.range(0.15, 0.3)), rng.range(0, 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ece7da';
  ctx.fillRect(m(0.15), 0, m(0.14), c.height);
  ctx.fillRect(c.width - m(0.29), 0, m(0.14), c.height);
  const zebraTop = m(CHUNK_M / 2 - 1.5);
  for (let lane = 1; lane < laneCount; lane++) {
    const x = m(lane * laneW) - m(0.07);
    for (let y = 0; y < CHUNK_M; y += 6) {
      if (zebra && m(y + 3) > zebraTop && m(y) < zebraTop + m(3)) continue;
      ctx.fillRect(x, m(y), m(0.14), m(3));
    }
  }
  if (zebra) {
    for (let x = m(0.5); x < c.width - m(0.5); x += m(0.9)) ctx.fillRect(x, zebraTop, m(0.5), m(3));
  }
  // Faded paint: tar showing through the markings where tyres run over them.
  for (let i = 0; i < 260 * (roadW / 9); i++) {
    ctx.fillStyle = 'rgba(74,75,81,0.55)';
    ctx.fillRect(rng.range(0, c.width), rng.range(0, c.height), rng.range(2, 6), rng.range(2, 5));
  }
  if (puddles) {
    for (let i = 0; i < 4; i++) {
      const p: Puddle = [rng.range(m(0.8), c.width - m(0.8)), rng.range(m(1), c.height - m(1)), m(rng.range(0.5, 1.3)), m(rng.range(0.35, 0.8))];
      puddles.push(p);
      ctx.fillStyle = 'rgba(40,48,64,0.55)';
      puddleShape(ctx, p, 1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(170,186,210,0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  return c;
}

/** The outline of a puddle: water lies in the low places, so it never makes a neat oval. */
function puddleShape(ctx: CanvasRenderingContext2D, [x, y, rx, ry]: Puddle, k: number): void {
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const r = 0.8 + 0.2 * Math.sin(a * 2 + x) + 0.16 * Math.sin(a * 3 + y) + 0.09 * Math.sin(a * 5 + x + y);
    ctx.lineTo((x + Math.cos(a) * rx * r) * k, (y + Math.sin(a) * ry * r) * k);
  }
  ctx.closePath();
}

/** Shine map for a wet road tile: damp tar shines a little, puddles shine a lot. */
export function roadShine(w: number, h: number, puddles: Puddle[]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w / 4));
  c.height = Math.max(1, Math.round(h / 4));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  ctx.fillStyle = '#4a4a4a';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#ffffff';
  for (const p of puddles) {
    puddleShape(ctx, p, 0.25);
    ctx.fill();
  }
  return c;
}

/**
 * A lamp's cone of lit air: an upright card across the road, 0.5 m wide at the head and 5 m at the
 * ground, mapped onto the lower half of the round light texture so it is brightest at the lamp and
 * fades out at its sides and foot. Seen from straight above it is edge on, so the top view keeps
 * its clear road.
 */
function lampCone(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 5.7, 4, 5);
  const p = g.attributes.position!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) {
    const down = 0.5 - p.getY(i) / 5.7;
    p.setXY(i, p.getX(i) * (0.5 + 4.5 * down), p.getY(i) + 2.95);
    uv.setY(i, 0.5 - 0.5 * down ** 1.5);
  }
  return g;
}

/** Soft round light for the night light pools. */
export function poolTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A tall New York tower: brick or glass, a grid of windows, water tank on the roof. */
function buildSkyscraper(
  b: GeoBuilder, glow: GeoBuilder, rng: Rng, style: CityStyle, lotX: number, side: number, z: number,
  sign: ((w: number, h: number, x: number, y: number, z: number, side: number) => void) | null, row: EndWall[],
): number {
  const width = Math.min(CHUNK_M - z, rng.range(8, 12));
  const depth = rng.range(12, 16);
  const glass = rng.chance(0.4);
  const floors = glass ? rng.int(22, 36) : rng.int(12, 20);
  const fh = 3.2;
  const h = floors * fh;
  const cx = side * (lotX + 0.6 + depth / 2);
  const cz = -(z + width / 2);
  const face = side * (lotX + 0.6) - side * 0.02;
  const wall = glass ? pick(rng, ['#3d5872', '#4a6680', '#2e4258']) : pick(rng, style.walls);
  b.box(depth, h, width - 0.3, cx, h / 2, cz, wall);
  row.push({ face: side * (lotX + 0.6), depth, z0: z, z1: z + width, h, fh, tower: true, wall });
  // Setback crown on top.
  b.box(depth * 0.7, fh * 2, (width - 0.3) * 0.7, cx + side * 1, h + fh, cz, glass ? '#5a7894' : wall);
  b.box(depth + 0.3, 0.5, width, cx, 3.6, cz, glass ? '#2a3440' : '#cfc6b6');
  // At least 1.5 m per window column: a narrow lot at the end of a block used to get two columns
  // that overlapped, and the overlapping panes z-fought.
  // A sliver of a lot at the block's end gets no windows: they would hang past its wall onto
  // the next building's front.
  const cols = width < 2.4 ? 0 : Math.max(1, Math.floor((width - 1) / 1.5));
  for (let f = 2; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const wz = -(z + 0.9 + c * ((width - 1.4) / cols) + 0.35);
      const lit = rng.chance(style.litRate * 0.7);
      if (lit || !glass) pane(b, glow, rng, face, side, 0.045, f * fh + 1.5, wz, 0.8, 1.6, lit, style.window, style.windowLit);
    }
  }
  // Wooden water tank on legs.
  if (!glass) {
    const tx = cx + side * rng.range(-2, 2);
    for (const [lx, lz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const) b.box(0.12, 2, 0.12, tx + lx, h + 1, cz + lz, '#3a2e24');
    b.cylinder(1.0, 2.2, tx, h + 3.1, cz, '#7a5a3c', 10);
    b.cylinder(1.05, 0.9, tx, h + 4.6, cz, '#4a3a2c', 10, 0.1);
  }
  // Lobby: lit glass doors and a sign over them.
  if (width > 3) {
    const lw = width - 2.5;
    pane(b, glow, rng, face, side, 0.08, 1.4, cz, lw, 2.6, true, '#1c232c', '#c79a5e');
    glow.box(0.05, 0.06, lw * 0.8, face - side * 0.09, 2.55, cz, '#f3dcae');
    // The porter's desk, and a plant by it.
    b.box(0.03, 0.75, lw * 0.3, face - side * 0.1, 0.5, cz - lw * 0.2, '#3a2a20');
    b.box(0.03, 0.4, 0.3, face - side * 0.1, 0.32, cz + lw * 0.3, '#2c2a28');
    b.blob(0.24, face - side * 0.12, 0.78, cz + lw * 0.3, '#3d5c38', 1.2);
    const bars = Math.max(2, Math.round(lw / 1.2));
    for (let i = 0; i <= bars; i++) b.box(0.1, 2.6, 0.07, face - side * 0.09, 1.4, cz - lw / 2 + (i / bars) * lw, '#2f3236');
    b.box(0.1, 0.07, lw, face - side * 0.09, 2.12, cz, '#2f3236');
  }
  if (sign) sign(Math.min(5, width - 2), 1.1, face - side * 0.14, 3.0, cz, side);
  return width;
}

/** The two walls of a building that face along the road: where it stands, and how high it goes. */
interface EndWall {
  /** The road side of it, how deep it is, and its two ends along the road (z0 the nearer, both positive). */
  face: number;
  depth: number;
  z0: number;
  z1: number;
  h: number;
  fh: number;
  tower: boolean;
  wall: string;
}

/**
 * What stands above its neighbour shows a side wall to the whole road, and from the air nothing else is seen of
 * it. So it gets what such walls have: small windows up the stairs and the bathrooms, a hood over
 * each, soil pipes, and rain stains under the parapet. Only what the next house leaves in view is built.
 */
function endWalls(b: GeoBuilder, glow: GeoBuilder, rng: Rng, row: readonly EndWall[], side: number, style: CityStyle, india: boolean): void {
  const pipe = india ? '#6f6a62' : '#3d4044';
  row.forEach((w, i) => {
    if (w.depth < 3) return;
    for (const near of [true, false]) {
      const next = row[near ? i - 1 : i + 1];
      // (At the end of a block the next house is not known: most of them are about this high.)
      const from = Math.max(1, Math.ceil(((next ? next.h : 7) + 0.4) / w.fh));
      const floors = Math.floor((w.h - 0.6) / w.fh);
      if (from >= floors) continue;
      const z = near ? -w.z0 - 0.15 : -w.z1 + 0.15;
      const out = near ? 1 : -1;
      const at = (d: number): number => w.face + side * d;
      const low = from * w.fh;
      // Where they go, by how deep the house is.
      const cols = w.tower ? [w.depth * 0.3, w.depth * 0.5, w.depth * 0.74] : w.depth > 8 ? [w.depth * 0.28, w.depth * 0.66] : [w.depth * 0.45];
      for (let f = from; f < floors; f++) {
        const y = f * w.fh + 1.55;
        cols.forEach((d, c) => {
          const stair = w.tower && c === 1;
          const [ww, wh] = stair ? [1.3, 2.2] : w.tower ? [0.95, 1.15] : [0.62, 0.78];
          b.box(ww + 0.16, wh + 0.16, 0.06, at(d), y, z + out * 0.02, w.tower ? '#e3e7ec' : '#d9d2c2');
          if (rng.chance(style.litRate * 0.7)) glow.box(ww, wh, 0.08, at(d), y, z + out * 0.04, style.windowLit);
          else b.box(ww, wh, 0.08, at(d), y, z + out * 0.04, stair ? '#3d5872' : style.window);
          if (!GeoBuilder.facade) return;
          if (stair) b.box(0.06, wh, 0.1, at(d), y, z + out * 0.05, '#cfd6de');
          else b.box(ww + 0.4, 0.07, 0.34, at(d), y + wh / 2 + 0.14, z + out * 0.17, style.roofTrim);
          if (india && !stair && rng.chance(0.16)) b.rbox(0.8, 0.5, 0.34, at(d), y - wh / 2 - 0.42, z + out * 0.2, '#d8d6cc', 0.04);
        });
      }
      // Pipes from the roof down, with their joints.
      for (const d of w.depth > 8 ? [cols[0]! + 0.85, cols[cols.length - 1]! + 0.85] : [cols[0]! + 0.75]) {
        b.cylinder(0.055, w.h - low, at(d), (w.h + low) / 2, z + out * 0.09, pipe, 6);
        if (GeoBuilder.facade) for (let y = low + 1.4; y < w.h; y += 2.9) b.cylinder(0.08, 0.12, at(d), y, z + out * 0.09, pipe, 6);
      }
      // A band where each floor's slab runs through, and the wall gone dark where the rain comes off the roof.
      if (GeoBuilder.facade) {
        for (let f = from; f < floors; f += w.tower ? 1 : 2) b.box(w.depth - 0.1, 0.12, 0.05, at(w.depth / 2), f * w.fh + 0.05, z + out * 0.015, shadeHex(w.wall, 0.86));
        for (let k = 0; k < 4; k++) {
          const len = rng.range(0.6, 2.4);
          b.box(rng.range(0.25, 0.7), len, 0.012, at(w.depth * (0.12 + k * 0.24)), w.h - len / 2, z + out * 0.004, shadeHex(w.wall, 0.72));
        }
      }
    }
  });
}

/** What a footpath and its gutter have picked up: covers, a slab laid later, damp, oil and leaves along the kerb. */
function footpathMarks(b: GeoBuilder, rng: Rng, x: number, gutter: number, base: string, india: boolean): void {
  const lie = (w: number, l: number, px: number, z: number, y: number, c: string): void => b.add(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), c, px, y, z);
  const y = WALK_H + 0.006;
  for (let i = 0; i < 4; i++) lie(rng.range(0.5, 1.3), rng.range(0.5, 2), x + rng.range(-0.5, 0.5), -rng.range(1.5, CHUNK_M - 1.5), y + i * 0.0015, shadeHex(base, i % 2 ? 0.8 : india ? 1.12 : 0.9));
  if (rng.chance(0.7)) {
    const z = -rng.range(2, CHUNK_M - 2);
    lie(0.72, 0.72, x, z, y + 0.008, '#3b3d40');
    lie(0.6, 0.6, x, z, y + 0.01, '#55585b');
  }
  // Water stands and grit gathers where the road meets the kerb; a grating every block.
  for (let i = 0; i < 3; i++) lie(rng.range(0.25, 0.4), rng.range(1.5, 5), gutter + rng.range(-0.05, 0.05), -rng.range(3, CHUNK_M - 3), 0.012 + i * 0.001, i ? '#2c2a29' : '#3d3830');
  const g = -rng.range(4, CHUNK_M - 4);
  lie(0.4, 0.8, gutter, g, 0.018, '#121316');
  for (let k = -3; k <= 3; k++) lie(0.4, 0.035, gutter, g + k * 0.115, 0.021, '#4a4c50');
}

/** A café's corner of the footpath: round tables with bent-back chairs, and boxes of box-hedge at both ends. */
function cafeTables(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number, side: number): void {
  const iron = '#33383c';
  const seat = pick(rng, ['#8a3a30', '#2f5a4e', '#b08a3c']);
  for (const t of [0, 1]) {
    const tz = z - 0.9 - t * 1.75;
    b.cylinder(0.24, 0.03, x, 0.175, tz, iron, 14);
    b.cylinder(0.028, 0.72, x, 0.53, tz, iron, 7);
    b.cylinder(0.36, 0.03, x, 0.9, tz, '#d9d2c2', 20);
    b.add(new THREE.TorusGeometry(0.36, 0.014, 5, 22), iron, x, 0.9, tz, Math.PI / 2);
    // A candle in a glass, still burning.
    b.cylinder(0.035, 0.08, x + 0.06, 0.955, tz + 0.05, '#c9d4d8', 8);
    glow.ellipsoid(0.014, 0.028, 0.014, x + 0.06, 1.01, tz + 0.05, '#ffcf80', 6);
    for (const s of [-1, 1]) {
      const cz = tz + s * 0.56;
      b.cylinder(0.19, 0.03, x, 0.61, cz, seat, 14);
      for (const [dx, dz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]] as const) b.tube([[x + dx, 0.6, cz + dz], [x + dx * 1.25, 0.16, cz + dz * 1.25]], 0.012, iron, 0, 5);
      const back = Array.from({ length: 7 }, (_, i) => {
        const a = (i / 6) * Math.PI;
        return [x + Math.cos(a) * 0.18, 0.62 + Math.sin(a) * 0.42, cz + s * (0.13 + Math.sin(a) * 0.08)] as [number, number, number];
      });
      b.tube(back, 0.014, iron, 0, 5);
    }
  }
  const was = b.surface;
  for (const pz of [z + 0.2, z - 3.75]) {
    b.surface = Surf.Wood;
    b.rbox(0.62, 0.42, 0.36, x, 0.36, pz, '#5e4632', 0.02, 2);
    b.surface = Surf.Leaf;
    b.sway = 0.2;
    for (const dx of [-0.18, 0, 0.18]) b.puff(0.2, x + dx, 0.68, pz, '#33553a', 0.9, pz + dx);
    b.sway = 0;
  }
  b.surface = was;
  void side;
}

/** A hot-dog cart: a steel box with a counter and lids, two wheels, a row of bottles and a striped umbrella. */
function hotDogCart(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, side: number): void {
  b.rbox(0.72, 0.62, 1.35, x, 0.82, z, '#c3c8ce', 0.03, 2);
  b.rbox(0.82, 0.05, 1.45, x, 1.155, z, '#e2e6ea', 0.015, 2);
  b.box(0.012, 0.36, 1.1, x - side * 0.366, 0.84, z, '#c8362a');
  b.box(0.014, 0.1, 0.9, x - side * 0.372, 0.86, z, '#f6d25a');
  for (const [dz, c] of [[-0.35, '#9aa2aa'], [0, '#9aa2aa']] as const) b.ellipsoid(0.17, 0.07, 0.15, x, 1.18, z + dz, c, 12);
  for (const [i, c] of ['#c8281f', '#e2b32c', '#5d3a22'].entries()) {
    b.cylinder(0.032, 0.15, x - side * 0.24, 1.255, z + 0.36 + i * 0.09, c, 8);
    b.cylinder(0.012, 0.05, x - side * 0.24, 1.35, z + 0.36 + i * 0.09, c, 6, 0.004);
  }
  for (const s of [-1, 1]) {
    b.add(new THREE.TorusGeometry(0.21, 0.035, 6, 18), '#1c1d20', x + s * 0.4, 0.4, z - 0.25, 0, Math.PI / 2);
    for (let k = 0; k < 3; k++) b.box(0.012, 0.4, 0.014, x + s * 0.4, 0.4, z - 0.25, '#8a9098', (k * Math.PI) / 3);
  }
  b.box(0.05, 0.4, 0.05, x, 0.33, z + 0.55, '#8a9098');
  b.cylinder(0.02, 1.35, x, 1.8, z + 0.1, '#d6d9dd', 7);
  const N = 12;
  for (let i = 0; i < N; i++) {
    const [a0, a1] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2];
    const at = (a: number, r: number, y: number): [number, number, number] => [x + Math.cos(a) * r, y, z + 0.1 + Math.sin(a) * r];
    const [t, m0, m1, e0, e1] = [[x, 2.56, z + 0.1] as [number, number, number], at(a0, 0.6, 2.42), at(a1, 0.6, 2.42), at(a0, 1.05, 2.16), at(a1, 1.05, 2.16)];
    const f0 = at(a0, 1.05, 2.05);
    const f1 = at(a1, 1.05, 2.05);
    const up = [t, m1, m0, m0, m1, e1, m0, e1, e0, e0, e1, f1, e0, f1, f0];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...up, ...up.map((_, k) => up[k - (k % 3) + (2 - (k % 3))]!)].flat(), 3));
    g.computeVertexNormals();
    b.add(g, i % 2 ? '#f0ead8' : '#d0402e', 0, 0, 0);
  }
  glow.ellipsoid(0.05, 0.06, 0.05, x, 2.2, z + 0.1, '#ffd9a0', 8);
}

/** A London terrace house: brick, white sash windows, chimney, coloured door and railings. */
function buildTerrace(
  b: GeoBuilder, glow: GeoBuilder, rng: Rng, style: CityStyle, lotX: number, side: number, z: number,
  sign: (w: number, h: number, x: number, y: number, z: number, side: number) => void, pools: number[],
): number {
  const width = Math.min(CHUNK_M - z, rng.range(4.6, 5.6));
  const depth = rng.range(8, 10);
  const floors = rng.int(3, 5);
  const fh = 3;
  const h = floors * fh;
  const cx = side * (lotX + 1.4 + depth / 2);
  const cz = -(z + width / 2);
  const face = side * (lotX + 1.4) - side * 0.02;
  const wall = pick(rng, style.walls);
  b.surface = Surf.Brick;
  b.box(depth, h, width - 0.08, cx, h / 2, cz, wall);
  b.surface = Surf.Generic;
  // The roof sits on the wall and is a little narrower, so no face of it shares the wall's plane.
  b.box(depth * 0.9, 1.6, width - 0.12, cx, h + 0.8, cz, '#4a4a52', 0, 0, 0);
  // Chimney stack with pots.
  b.box(0.9, 1.6, 0.7, cx - side * 1, h + 1.8, cz + width / 2 - 0.4, '#8c4f3e');
  for (const dz of [-0.15, 0.15]) b.cylinder(0.1, 0.4, cx - side * 1, h + 2.8, cz + width / 2 - 0.4 + dz, '#b06a4e', 6);
  const shop = rng.chance(0.4);
  for (let f = 0; f < floors; f++) {
    for (const c of [-1, 1]) {
      if (f === 0 && (shop || c === -1)) continue;
      const wz = cz + c * width * 0.22;
      b.box(0.1, 1.7, 1.1, face, f * fh + 1.6, wz, '#f4f2ee');
      pane(b, glow, rng, face, side, 0.06, f * fh + 1.6, wz, 0.85, 1.45, rng.chance(style.litRate), style.window, style.windowLit);
      b.box(0.14, 0.06, 1.0, face - side * 0.02, f * fh + 1.6, wz, '#f4f2ee');
    }
  }
  if (shop) {
    shopfront(b, glow, rng, face, side, cz, width - 1.2, '#ffe2a8', 2.2);
    b.box(0.3, 0.7, width - 0.6, face - side * 0.15, 2.65, cz, pick(rng, style.awnings));
    sign(width - 1.0, 0.55, face - side * 0.32, 2.65, cz, side);
    pools.push(face - side * 1.6, cz, 2.2, 0);
  } else {
    // Front door with steps and black railings along the front.
    b.box(0.12, 2.2, 1.0, face - side * 0.02, 1.4, cz - width * 0.22, pick(rng, ['#1f3d2e', '#7a1f2b', '#202a6e', '#111114', '#e8c36a']));
    b.box(0.8, 0.3, 1.2, face - side * 0.4, 0.15, cz - width * 0.22, '#d8d2c4');
    for (let k = 0; k < 6; k++) b.box(0.04, 0.9, 0.04, side * (lotX + 0.1), 0.45, cz - width / 2 + 0.4 + k * ((width - 0.8) / 5), '#111114');
    b.box(0.05, 0.05, width - 0.6, side * (lotX + 0.1), 0.88, cz, '#111114');
  }
  // Small front area between pavement and house.
  b.box(1.4, 0.04, width, side * (lotX + 0.7), 0.02, cz, '#8f8f88');
  return width;
}

/** Bridge over a river: stone balustrade, ornate lamps, water far below. */
function buildBridgeSide(b: GeoBuilder, glow: GeoBuilder, rng: Rng, lotX: number, side: number, pools: number[]): void {
  waterParts.push(waterStrip(side * (lotX + 0.9), side * (lotX + 70), 0, -CHUNK_M, 0.01, '#3d5a68', false));
  b.box(0.6, 1.0, CHUNK_M, side * (lotX - 0.1), 0.5, -CHUNK_M / 2, '#cfc6b2');
  b.box(0.7, 0.15, CHUNK_M, side * (lotX - 0.1), 1.05, -CHUNK_M / 2, '#e2d9c4');
  // Bridge deck edge seen from above, and the pier below.
  b.box(1.2, 6, CHUNK_M, side * (lotX + 0.3), -3, -CHUNK_M / 2, '#8f8676');
  if (rng.chance(0.5)) b.box(4, 6, 3, side * (lotX - 1), -3.5, -12, '#7d7566');
  for (const lz of [3, 15]) {
    b.cylinder(0.1, 4.5, side * (lotX - 0.1), 3.3, -lz, '#1d2a24', 8);
    b.box(0.3, 0.5, 0.3, side * (lotX - 0.1), 5.8, -lz, '#1d2a24');
    glow.box(0.22, 0.35, 0.22, side * (lotX - 0.1), 5.8, -lz, '#ffe2a8');
    pools.push(side * (lotX - 0.8), -lz, 3, 1);
  }
  // A boat on the water now and then.
  if (rng.chance(0.4)) {
    const bx = side * (lotX + rng.range(10, 30));
    addBoat(b, rng, konkanLook(rng), bx, 0.01, -rng.range(6, 18), rng.range(-0.6, 0.6));
  }
}

/** Kerbside objects for New York and London. */
function streetFurniture(b: GeoBuilder, glow: GeoBuilder, rng: Rng, kind: 'india' | 'ny' | 'london', x: number, z: number, side: number): void {
  const r = rng.next();
  if (kind === 'ny') {
    if (r < 0.25) {
      // Fire hydrant.
      b.cylinder(0.2, 0.08, x, 0.2, z, '#a52019', 10);
      b.cylinder(0.14, 0.5, x, 0.46, z, '#c8281f', 10);
      b.cylinder(0.18, 0.05, x, 0.72, z, '#a52019', 10);
      b.ellipsoid(0.14, 0.13, 0.14, x, 0.75, z, '#c8281f', 10);
      b.cylinder(0.035, 0.08, x, 0.9, z, '#a52019', 5);
      for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.065, 0.065, 0.12, 8), '#d8d4c8', x, 0.56, z + s * 0.18, Math.PI / 2);
    } else if (r < 0.45) {
      // Newspaper boxes: a sloping top, a window with today's paper in it, on a stubby leg.
      for (let i = 0; i < 3; i++) {
        const [c, bz] = [pick(rng, ['#2b4a8a', '#c8281f', '#d8a52a', '#2f7e5a']), z + i * 0.52];
        b.box(0.12, 0.3, 0.12, x, 0.3, bz, '#2c2e33');
        b.rbox(0.42, 0.66, 0.44, x, 0.78, bz, c, 0.03, 2);
        b.box(0.02, 0.3, 0.32, x - side * 0.21, 0.9, bz, '#e6e2d4');
        b.box(0.022, 0.07, 0.28, x - side * 0.211, 0.99, bz, '#33353a');
      }
    } else if (r < 0.68) {
      // A bin of steel slats, and a hot-dog cart under its striped umbrella.
      b.cylinder(0.27, 0.8, x, 0.58, z, '#2e3b34', 14, 0.31);
      b.add(new THREE.TorusGeometry(0.31, 0.025, 5, 16), '#465a4e', x, 0.98, z, Math.PI / 2);
      hotDogCart(b, glow, x, z - 1.9, side);
    } else cafeTables(b, glow, rng, x, z, side);
  } else {
    if (r < 0.3) {
      // Red phone box with lit panels.
      b.box(0.95, 2.5, 0.95, x, 1.33, z, '#c8281f');
      b.box(1.0, 0.2, 1.0, x, 2.65, z, '#a52019');
      glow.box(0.97, 0.18, 0.5, x, 2.42, z, '#f4f2ee');
      for (const s of [-1, 1]) b.box(0.02, 1.4, 0.6, x + s * 0.48, 1.3, z, '#3a4a5a');
    } else if (r < 0.55) {
      // Pillar post box.
      b.cylinder(0.28, 1.4, x, 0.78, z, '#c8281f', 10);
      b.cylinder(0.3, 0.2, x, 1.55, z, '#a52019', 10, 0.18);
    } else {
      // Black bollards.
      for (let i = 0; i < 3; i++) b.cylinder(0.12, 0.9, x, 0.6, z + i * 1.2, '#111114', 8);
    }
  }
  void side;
}

/**
 * Open road outside the city. Highway: shoulders, fields, neem trees, dhabas and kilometre
 * stones. Ghat: a basalt cliff with waterfalls on the left and a parapet over the valley on
 * the right. Coast: beach, sea and palms on the left, Konkan houses on the right.
 */
function buildOpenRoad(style: CityStyle, seed: number, roadW: number, sight?: { hook: SightHook; kit: SightKit; b: GeoBuilder; glow: GeoBuilder; signs: GeoBuilder; pools: number[] }, signCells: Cell[] = []): BlockGeometry {
  /** Roadside buildings and boats claim their ground, so wrecks never land inside them. */
  const placer = new Placer();
  haloParts = [];
  haloLamp = [];
  const b = sight?.b ?? new GeoBuilder();
  const glow = sight?.glow ?? new GeoBuilder();
  const signs = sight?.signs ?? new GeoBuilder();
  const rng = new Rng(seed);
  // Shop boards for highway towns, from the same atlas as the city's (no draw: no cells, no boards).
  const boardRng = new Rng(seed + 404);
  const fresh = noRepeat(signCells.length);
  const board: BoardFn | undefined = signCells.length ? (w, h, x, y, z, side) => {
    signs.addAtlas(new THREE.PlaneGeometry(w, h), signCells[fresh(boardRng.int(0, signCells.length))]!, x, y, z, (-side * Math.PI) / 2);
  } : undefined;
  const pools: number[] = sight?.pools ?? [];
  const half = roadW / 2;
  const t = style.terrain;
  const SH = 2.2;
  const edge = half + CURB_W + SH;
  const night = style.litRate > 0.3;
  /** Sides with open fields, and their colour. */
  const fields: Array<readonly [-1 | 1, string]> = [];

  for (const side of [-1, 1] as const) {
    // Edge line, black and white kerb stones, and a dusty shoulder.
    b.surface = Surf.Concrete;
    for (let z = 0; z < CHUNK_M; z++) {
      b.box(CURB_W, KERB_H.shoulder, 1, side * (half + CURB_W / 2), KERB_H.shoulder / 2, -z - 0.5, z % 2 === 0 ? (t === 'ghat' ? style.curbA : '#e8e4d8') : '#1c1c1f');
    }
    b.surface = Surf.Sand;
    b.box(SH, VERGE_H.shoulder, CHUNK_M, side * (half + CURB_W + SH / 2), VERGE_H.shoulder / 2, -CHUNK_M / 2, t === 'ghat' ? '#8f8676' : style.footpath);
    b.surface = Surf.Generic;
    shoulderLitter(b, rng, side * (half + CURB_W + 0.15), side * (edge - 0.15), CHUNK_M, 0.06, t !== 'coast' || side === 1, t === 'ghat' ? '#8f8676' : style.footpath);
    if (sight?.hook.clear === side) continue;

    const valley = t === 'ghat' && side === 1;
    const cliff = t === 'ghat' && side === -1;
    const sea = t === 'coast' && side === -1;

    if (cliff) {
      // Earth at the foot of the cliff, so nothing shows through to the valley floor far below.
      b.surface = Surf.Grass;
      b.box(4, 0.04, CHUNK_M, side * (edge + 1.6), -0.02, -CHUNK_M / 2, '#5e5644');
      b.surface = Surf.Generic;
      // Basalt cliff in lava layers, moss and ferns on the ledges, forest on top.
      ghatCliff(b, rng, side, edge + 0.4, CHUNK_M);
      // A monsoon waterfall down the rock.
      if (rng.chance(0.4)) {
        const wz = -rng.range(4, CHUNK_M - 4);
        const wh = 14;
        b.box(0.15, wh, 0.9, side * (edge + 0.3), wh / 2, wz, '#d9eaf2');
        b.box(0.1, wh, 0.4, side * (edge + 0.22), wh / 2, wz + 0.2, '#f2f8fb');
        b.blob(0.8, side * (edge + 0.2), 0.3, wz, '#e8f2f6', 0.4);
        // Drain across the shoulder.
        b.box(SH, 0.02, 0.8, side * (half + CURB_W + SH / 2), 0.065, wz, '#7f9aa6');
      }
      // A little roadside shrine painted orange.
      if (rng.chance(0.15)) {
        const sz = -rng.range(3, CHUNK_M - 3);
        b.box(0.9, 0.9, 0.9, side * (edge - 0.5), 0.45, sz, '#e8702a');
        b.box(1.1, 0.12, 1.1, side * (edge - 0.5), 0.95, sz, '#c9c1ad');
      }
      continue;
    }

    if (valley) {
      // A galvanised W-beam crash barrier over the drop: steel posts, the twin-ribbed rail with a
      // rounded profile so it catches a long soft highlight, amber reflectors, and now and then a
      // stretch a truck has bent outwards.
      const gapAt = rng.chance(0.2) ? rng.range(3, CHUNK_M - 6) : -10;
      const rx = side * (edge + 0.25);
      b.surface = Surf.Metal;
      b.surface = Surf.Generic;
      for (let z = 1; z < CHUNK_M; z += 2) b.box(0.14, 0.8, 0.12, rx + side * 0.14, 0.4, -z, '#8a939a');
      const runs: Array<[number, number, number]> = gapAt > 0 ? [[0, gapAt, 0], [gapAt, gapAt + 4, 1], [gapAt + 4, CHUNK_M, 0]] : [[0, CHUNK_M, 0]];
      for (const [z0, z1, bent] of runs) {
        const len = z1 - z0 + (bent ? 0 : 0.02);
        const zc = -(z0 + z1) / 2;
        const lean = bent ? side * 0.22 : 0;
        const dx = bent ? side * 0.25 : 0;
        b.surface = Surf.Generic;
        b.rbox(0.12, 0.2, len, rx + dx, 0.68, zc, '#dfe6ea', 0.05, 1, 0, 0, lean);
        b.rbox(0.12, 0.2, len, rx + dx, 0.44, zc, '#d2dade', 0.05, 1, 0, 0, lean);
        // The recess between the ribs.
        b.box(0.06, 0.06, len, rx + dx + side * 0.04, 0.56, zc, '#8c969d', 0, 0, lean);
      }
      b.surface = Surf.Generic;
      for (let z = 1; z < CHUNK_M; z += 4) b.box(0.03, 0.08, 0.12, rx - side * 0.05, 0.66, -z, '#f2a81c');
      // Bonnet monkeys sitting on the wall.
      if (rng.chance(0.35)) {
        const mz = -rng.range(2, CHUNK_M - 2);
        const mx = side * (edge + 0.25);
        b.box(0.28, 0.32, 0.22, mx, 0.9, mz, '#8a7a68');
        b.box(0.2, 0.2, 0.2, mx, 1.16, mz + 0.04, '#9a8a76');
        b.box(0.12, 0.1, 0.03, mx - side * 0.1, 1.16, mz + 0.15, '#d9a88a');
        b.box(0.04, 0.04, 0.4, mx + side * 0.05, 0.84, mz - 0.3, '#8a7a68', 0.5, 0, 0);
      }
      // The Sahyadri drop: basalt tiers stepping down to paddy fields far below, and flat-topped
      // hills across the valley (see terrain.ts ghatValley).
      ghatValley(b, rng, side, edge, CHUNK_M, style.leaf);
      continue;
    }

    if (sea) {
      // A narrow beach right off the shoulder, so the sea is in view: wet sand at the water's edge,
      // the waves washing in, boats pulled up and others out on the water.
      const shore = edge + 0.9;
      b.surface = Surf.Sand;
      b.box(4, 0.04, CHUNK_M, side * (edge + 2), -0.02, -CHUNK_M / 2, '#e0cc98');
      // Darker wet sand where the waves reach.
      // Its top sits 1.2 cm above the dry sand: a shared plane would z-fight and flicker.
      b.box(3.2, 0.03, CHUNK_M, side * (shore + 1.4), -0.003, -CHUNK_M / 2, '#b8a273');
      b.surface = Surf.Generic;
      waterParts.push(waterStrip(side * (shore + 0.4), side * (shore + 180), 0, -CHUNK_M, 0.02, '#2f7590', true));
      if (rng.chance(0.4)) {
        const bz = -rng.range(4, CHUNK_M - 4);
        const col = pick(rng, ['#2e6fb7', '#d8432f', '#f2c230', '#2f9e74']);
        // A hodi pulled up on the sand, leaning on its keel, a log under the bow.
        addBoat(b, rng, { kind: 'canoe', paint: col, trim: '#f4f2ee', len: rng.range(4.6, 5.6), afloat: false }, side * (edge + 1.6), 0, bz, rng.range(-0.15, 0.15), side * 0.12);
        placer.reserve({ x: side * (edge + 1.6), z: bz - 0.4, hw: 1.0, hl: 3.4, yaw: 0 }, 'boat');
        placer.reserve({ x: side * (edge - 0.6), z: bz + 4, hw: 0.3, hl: 1.4, yaw: 0 }, 'net');
        b.add(new THREE.CylinderGeometry(0.1, 0.1, 1.3, 6).rotateZ(Math.PI / 2), '#6b5434', side * (edge + 1.6), 0.08, bz - 2);
        // A net drying on poles on the shoulder beside it.
        b.box(0.04, 1.1, 0.04, side * (edge - 0.6), 0.55, bz + 2.8, '#6b4a2f');
        b.box(0.04, 1.1, 0.04, side * (edge - 0.6), 0.55, bz + 5.2, '#6b4a2f');
        b.box(0.02, 0.8, 2.4, side * (edge - 0.6), 0.65, bz + 4, '#5a6a5a');
      }
      // Fishing boats out on the water, and dark rocks in the surf.
      if (rng.chance(0.5)) {
        const bx = side * (shore + rng.range(4.5, 12));
        const bz = -rng.range(4, CHUNK_M - 4);
        addBoat(b, rng, konkanLook(rng), bx, 0.02, bz, rng.range(-0.5, 0.5) + (rng.chance(0.5) ? Math.PI : 0));
      }
      // Further out on the story roads, now and then, a grey navy patrol boat holding station.
      if (style.outbreak && rng.chance(0.12)) {
        addBoat(b, rng, { kind: 'navy', paint: '#8a9096', trim: '#6a7076', len: rng.range(18, 22), afloat: true }, side * (shore + rng.range(13, 20)), 0.02, -CHUNK_M / 2, rng.range(-0.15, 0.15));
      }
      for (let i = 0; i < 2; i++) {
        if (!rng.chance(0.45)) continue;
        const rz = -rng.range(2, CHUNK_M - 2);
        const rx = side * (shore + rng.range(1.5, 7));
        b.surface = Surf.Rock;
        b.blob(rng.range(0.5, 1.1), rx, -0.1, rz, pick(rng, ['#3a3836', '#45413c', '#2e2c2a']), 0.55);
        b.surface = Surf.Generic;
      }
      for (let z = rng.range(2, 6); z < CHUNK_M - 1; z += rng.range(5, 9)) palm(b, rng, side * (edge + rng.range(-0.8, 0.8)), -z, side * rng.range(0.1, 0.3));
      continue;
    }

    // Fields behind the shoulder, in strips.
    const fieldCol = pick(rng, t === 'coast' ? ['#4f7f3a', '#5f8a40'] : ['#6f8f3e', '#b08a4a', '#7f9a46', '#a08050']);
    b.surface = Surf.Grass;
    b.box(60, 0.03, CHUNK_M, side * (edge + 30), -0.01, -CHUNK_M / 2, fieldCol);
    if (!sight?.hook.clear) fields.push([side, fieldCol]);
    b.surface = Surf.Generic;
    for (let i = 0; i < 8; i++) b.box(0.25, 0.04, CHUNK_M, side * (edge + 3 + i * 2.2), 0.01, -CHUNK_M / 2, '#5f6f38');
    // Now and then a hamlet stands in the fields beside the highway, or the edge of a town: a row
    // of shops. They draw from their own seed, so the rest of the roadside keeps its old layout.
    const vr = new Rng(seed * 7 + side * 131 + 977);
    const roll = vr.next();
    const village = t === 'highway' && roll < 0.24;
    const town = t === 'highway' && !village && roll < 0.36;
    // Wild grass and flowers along the verge, and the odd flowering shrub (the shop apron has none).
    if (!town) verge(b, rng, side * (edge + 0.2), side * (edge + 5), 0, -CHUNK_M, 34, t !== 'coast' && fieldCol !== '#6f8f3e' && fieldCol !== '#7f9a46', night ? glow : undefined);
    for (let z = rng.range(3, 9); z < CHUNK_M - 2; z += rng.range(7, 13)) shrub(b, rng, side * (edge + rng.range(0.6, 2.4)), -z, rng.range(0.8, 1.2), night ? glow : undefined);
    fieldDetail(b, rng, side, edge, CHUNK_M, style.leaf, t !== 'coast' && fieldCol !== '#6f8f3e' && fieldCol !== '#7f9a46', village);
    if (village) hamlet(b, glow, vr, side, edge, CHUNK_M, placer, night);
    if (town) shopRow(b, glow, vr, side, edge, CHUNK_M, placer, night, board);

    if (t === 'coast') {
      // Konkan house: laterite walls and a red tiled roof, a mango tree beside it.
      if (rng.chance(0.55)) {
        const hz = -rng.range(5, CHUNK_M - 5);
        const hx = side * (edge + rng.range(5, 8));
        b.box(5, 2.6, 6, hx, 1.3, hz, pick(rng, ['#b0603f', '#a8553a', '#c9b48a']));
        b.cylinder(4.6, 1.8, hx, 3.5, hz, '#8a3a2a', 4, 0.1);
        b.box(0.05, 1.8, 1.0, hx - side * 2.52, 0.9, hz, '#5a3f2a');
        if (night && rng.chance(0.6)) glow.box(0.05, 0.8, 0.8, hx - side * 2.53, 1.5, hz + 1.8, '#ffd98a');
        else b.box(0.05, 0.8, 0.8, hx - side * 2.52, 1.5, hz + 1.8, '#2d3a4a');
      }
      for (let z = rng.range(2, 6); z < CHUNK_M - 1; z += rng.range(6, 10)) {
        if (rng.chance(0.5)) palm(b, rng, side * (edge + rng.range(1, 3)), -z, -side * rng.range(0.05, 0.2));
        else canopyTree(b, rng, style.leaf, style.trunk, side * (edge + rng.range(1.5, 3)), -z, side, rng.range(0.85, 1.1), rng.chance(0.3) ? 0.7 : 0);
      }
    } else {
      // Neem trees along the highway, trunks painted white and red.
      for (let z = rng.range(2, 8); z < CHUNK_M - 1; z += rng.range(8, 14)) {
        if (town) continue;
        const tx = side * (edge + 0.9);
        canopyTree(b, rng, style.leaf, style.trunk, tx, -z, side, rng.range(0.95, 1.15));
        b.cylinder(0.32, 0.6, tx, 0.3, -z, '#e8e4d8', 7);
        b.cylinder(0.32, 0.2, tx, 0.7, -z, '#c0392b', 7);
      }
      // Dhaba: a tin-roofed shed, cots out front, a truck parked beside.
      if (rng.chance(0.22) && !village && !town) {
        const dz = -rng.range(7, CHUNK_M - 7);
        const dx = side * (edge + 5);
        placer.reserve({ x: side * (edge + 4.25), z: dz, hw: 3.3, hl: 4.3, yaw: 0 }, 'dhaba');
        b.box(5, 2.5, 7, dx, 1.25, dz, pick(rng, ['#e6d6b0', '#d9a48f', '#9fd3c7']));
        b.box(6.5, 0.12, 8.5, dx - side * 0.6, 2.8, dz, '#9aa0a6', 0, 0, side * 0.12);
        b.box(5.2, 0.9, 0.12, dx - side * 0.2, 3.4, dz + 3.6, pick(rng, ['#d8432f', '#1f8a4f', '#f0a020']));
        for (const cz of [-2, 0, 2]) {
          b.box(1.0, 0.1, 1.9, dx - side * 3.4, 0.45, dz + cz, '#c9a46a');
          for (const k of [-1, 1]) for (const m of [-1, 1]) b.box(0.08, 0.45, 0.08, dx - side * 3.4 + k * 0.45, 0.22, dz + cz + m * 0.9, '#5a3f2a');
        }
        if (night) {
          for (let i = 0; i < 8; i++) glow.box(0.12, 0.12, 0.12, dx - side * 2.6, 2.6, dz - 3.5 + i, pick(rng, ['#ff4f4f', '#4fd6ff', '#ffd23f', '#6bff9a']));
          pools.push(dx - side * 3.4, dz, 4, 0);
        }
      }
      // Kilometre stone: white with a yellow cap.
      if (side === 1) {
        const mz = -rng.range(2, CHUNK_M - 2);
        b.box(0.55, 0.55, 0.22, side * (half + CURB_W + 0.7), 0.3, mz, '#f2efe6');
        b.cylinder(0.275, 0.22, side * (half + CURB_W + 0.7), 0.66, mz, '#f2c230', 10);
      }
      // Power line on the left.
      if (side === -1) {
        const px = side * (edge + 2.5);
        b.cylinder(0.13, 8, px, 4, -10, '#8f8a80', 6, 0.1);
        b.box(0.12, 0.12, 1.6, px, 7.6, -10, '#4a4640', 0, Math.PI / 2, 0);
        // The wires sag between this pole and the next block's, in four straight runs each.
        for (const off of [-0.65, 0, 0.65]) {
          const sag = 0.7 + off * 0.15;
          const at = (t: number): [number, number] => [-10 - t * CHUNK_M, 7.5 - sag * 4 * t * (1 - t)];
          for (let k = 0; k < 4; k++) {
            const [z1, y1] = at(k / 4);
            const [z2, y2] = at((k + 1) / 4);
            const run = Math.hypot(z2 - z1, y2 - y1);
            b.sway = 2;
            b.box(0.025, 0.025, run, px + off, (y1 + y2) / 2, (z1 + z2) / 2, '#1c1c1f', Math.atan2(y1 - y2, z1 - z2) * -1, 0, 0);
            b.sway = 0;
          }
        }
      }
    }
  }

  if (t === 'ghat' && rng.chance(0.3)) {
    // Yellow warning board: sharp bends ahead.
    const sz = -rng.range(3, CHUNK_M - 3);
    const sx = half + CURB_W + 0.8;
    b.box(0.08, 1.6, 0.08, sx, 0.8, sz, '#8f8a80');
    b.box(0.06, 0.9, 0.9, sx, 1.9, sz, '#f2c230', 0, 0, 0);
    b.box(0.07, 0.4, 0.12, sx - 0.01, 1.95, sz, '#1c1c1f', 0.6, 0, 0);
  }

  // Distant hills behind the road.
  if (style.hills && t !== 'ghat') {
    for (const side of [-1, 1] as const) {
      if (t === 'coast' && side === -1) continue;
      const hx = side * (edge + rng.range(50, 70));
      farHill(b, rng, hx, -rng.range(4, 20));
    }
  }

  if (style.outbreak && (t === 'highway' || t === 'ghat' || t === 'coast')) outbreakProps(b, glow, rng, t, half + CURB_W, edge, night, pools, placer);
  // Standing grass last, round whatever has been put down.
  const blades = GeoBuilder.leafFine ? 2600 : 500;
  const free = (x: number, z: number): boolean => placer.fits({ x, z, hw: 0.35, hl: 0.35, yaw: 0 });
  for (const [side, ground] of fields) sward(b, new Rng(seed * 3 + side), side * (edge + 0.1), side * (edge + 8.5), 0, -CHUNK_M, blades, ground, free);
  sight?.hook.build(sight.kit);

  const quads = new GeoBuilder();
  takeHalos(quads);
  for (let i = 0; i < pools.length; i += 4) {
    const r = pools[i + 2]!;
    const g = new THREE.PlaneGeometry(r * 2, r * 2);
    g.rotateX(-Math.PI / 2);
    quads.sway = pools[i + 3]! > 1 ? pools[i + 3]! - 1 : 0;
    quads.add(g, '#ffcf8a', pools[i]!, 0.2, pools[i + 1]!);
  }
  quads.sway = 0;
  return { verge: 'shoulder', main: b.build(true), glow: glow.build(), pools: quads.build(), signs: signs.build(), water: takeWater(), crowd: new THREE.BufferGeometry(), fires: takeFires() };
}
