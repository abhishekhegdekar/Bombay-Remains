import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Rng } from '../core/rng';
import { Surf } from './surfaces';

/**
 * Tanvi's workshop, where the garage shows each ride: a real room instead of a dark disc on the
 * road. Polished concrete with oil stains and drain channels, a steel turntable with tread plate
 * and a hazard-striped edge, tool walls, shelving with tyres and parts, a car up on a two-post lift,
 * a glass-fronted office, a roller shutter and hanging lamps that pool warm light on the floor.
 *
 * Built once into three merged geometries (solid, glowing, glass), so the whole room costs about
 * three draw calls. The ride stands at the origin. The walls are single-sided planes facing in:
 * the orbiting camera can sit outside them on a tall phone and still see in, because a wall seen
 * from behind is not drawn. The room never casts shadows into the shadow map (it is too big for
 * the shadow box); only the turntable does, so the ride's shadow falls on it.
 */
export interface ShowroomGeometry {
  /** Floor, walls and everything on them (vertex colours, surfaces). */
  main: THREE.BufferGeometry;
  /** Turntable: casts and takes shadows. */
  table: THREE.BufferGeometry;
  /** Lamps, signs and lit strips (unlit, full brightness). */
  glow: THREE.BufferGeometry;
  /** The office glass (see-through). */
  glass: THREE.BufferGeometry;
  /**
   * Roof trusses. Apart from the rest because the orbit camera flies just above them: drawn with
   * a material that cuts away whatever crosses the view of the ride (see cutLineOfSight).
   */
  trusses: THREE.BufferGeometry;
}

/** Half the room's width and depth, metres. The orbit camera is usually 6.5 to 12 m out. */
export const ROOM = 17;
/** Height of the walls; the ceiling is left open above the lamps' beams. */
const WALL_H = 7.5;
/** Turntable radius and height (the ride stands on top). */
export const TABLE_R = 3.1;
export const TABLE_H = 0.08;

const CONCRETE = '#77726b';
const CONCRETE_DK = '#68645e';
const WALL = '#8d8a84';
const WALL_LOW = '#5e6a72';
const STEEL = '#8c939b';
const STEEL_DK = '#4f555c';
const OIL = '#3e3b37';
const YELLOW = '#e8b31c';
const BLACK = '#1d1e21';
const WOOD = '#8a6a44';
const TYRE = '#1a1a1d';

/** A single-sided wall facing into the room, along one edge. */
function wall(b: GeoBuilder, side: 'n' | 's' | 'e' | 'w', colour: string, y0: number, h: number): void {
  const g = new THREE.PlaneGeometry(ROOM * 2, h);
  // Planes face +z; turn each to face the middle of the room.
  const at: Record<typeof side, [number, number, number]> = { n: [0, -ROOM, 0], s: [0, ROOM, Math.PI], e: [ROOM, 0, -Math.PI / 2], w: [-ROOM, 0, Math.PI / 2] };
  const [x, z, ry] = at[side];
  b.add(g, colour, x, y0 + h / 2, z, 0, ry, 0);
}

/**
 * Builds a box against a wall: `u` runs along the wall (from its middle), `d` is how far it
 * stands out, `y` its middle height. Works for all four walls.
 */
function onWall(b: GeoBuilder, side: 'n' | 's' | 'e' | 'w', u: number, d: number, y: number, w: number, h: number, depth: number, colour: string): void {
  const inset = ROOM - d - depth / 2;
  if (side === 'n') b.box(w, h, depth, u, y, -inset, colour);
  else if (side === 's') b.box(w, h, depth, -u, y, inset, colour);
  else if (side === 'e') b.box(depth, h, w, inset, y, u, colour);
  else b.box(depth, h, w, -inset, y, -u, colour);
}

export function buildShowroom(): ShowroomGeometry {
  const rng = new Rng(4242);
  const b = new GeoBuilder();
  const table = new GeoBuilder();
  const glow = new GeoBuilder();
  const glass = new GeoBuilder();
  const trusses = new GeoBuilder();

  // Floor: big polished concrete slabs with saw-cut joints between them.
  b.surface = Surf.Concrete;
  // The last row is cut short so the slabs stop at the walls.
  for (let x = -ROOM; x < ROOM - 0.01; x += 3) {
    const w = Math.min(3, ROOM - x);
    for (let z = -ROOM; z < ROOM - 0.01; z += 3) {
      const d = Math.min(3, ROOM - z);
      const shade = (Math.floor(x / 3) + Math.floor(z / 3)) % 2 ? CONCRETE : CONCRETE_DK;
      b.box(w - 0.04, 0.04, d - 0.04, x + w / 2, -0.02, z + d / 2, shade);
    }
  }
  // The joints show as the darker bed below the slabs.
  b.box(ROOM * 2, 0.04, ROOM * 2, 0, -0.06, 0, '#45423e');
  b.surface = 0;
  // Oil stains: dark, uneven, where cars have stood and leaked; each at its own height so none fight.
  for (let i = 0; i < 14; i++) {
    let x = rng.range(-ROOM + 2, ROOM - 2);
    let z = rng.range(-ROOM + 2, ROOM - 2);
    const r0 = Math.hypot(x, z);
    if (r0 < TABLE_R + 1.6) {
      // Not under the turntable: push it out to the floor round it.
      const k = (TABLE_R + 1.6) / Math.max(0.1, r0);
      x *= k;
      z *= k;
    }
    const r = rng.range(0.35, 1.1);
    const g = new THREE.CircleGeometry(r, 9);
    g.rotateX(-Math.PI / 2);
    g.scale(1, 1, rng.range(0.5, 1));
    b.add(g, OIL, x, 0.02 + i * 0.002, z, 0, rng.range(0, 3), 0);
  }
  // A drain channel with a steel grating across the room, and painted bay lines.
  b.box(0.36, 0.012, ROOM * 1.6, -7.5, 0.006, 0, '#2a2a2c');
  for (let z = -ROOM * 0.8; z < ROOM * 0.8; z += 0.3) b.box(0.32, 0.02, 0.04, -7.5, 0.012, z, STEEL_DK);
  for (const x of [7, 12]) b.box(0.12, 0.012, 9, x, 0.008, 6, '#d9c38a');
  b.box(5.12, 0.012, 0.12, 9.5, 0.008, 1.5, '#d9c38a');

  // Walls: pale upper, a painted dado below, a skirting line.
  for (const s of ['n', 's', 'e', 'w'] as const) {
    wall(b, s, WALL, 1.4, WALL_H - 1.4);
    wall(b, s, WALL_LOW, 0, 1.4);
  }
  // Roof trusses: steel beams across the top, seen from the high camera.
  for (let x = -ROOM + 3; x < ROOM; x += 5) trusses.box(0.25, 0.4, ROOM * 2, x, WALL_H - 0.2, 0, STEEL_DK);

  // North wall: the tool wall. Pegboard, outlines of tools, a long workbench with a vice.
  onWall(b, 'n', -6, 0.02, 2.6, 9, 1.8, 0.04, '#b79a6a');
  for (let i = 0; i < 18; i++) {
    const u = -10 + (i % 9) * 1.0;
    const y = i < 9 ? 3.1 : 2.3;
    const kind = i % 4;
    const h = kind === 0 ? 0.6 : kind === 1 ? 0.35 : 0.45;
    onWall(b, 'n', u, 0.08, y, kind === 3 ? 0.3 : 0.08, h, 0.04, kind === 2 ? '#c8281f' : '#3d4046');
  }
  onWall(b, 'n', -6, 0.1, 0.95, 9, 0.1, 0.9, WOOD);
  onWall(b, 'n', -6, 0.15, 0.45, 8.6, 0.9, 0.7, '#4a5058');
  for (let i = 0; i < 6; i++) onWall(b, 'n', -9.8 + i * 1.45, 0.11, 0.55, 1.2, 0.02, 0.02, '#8a9098');
  onWall(b, 'n', -2.2, 0.6, 1.15, 0.3, 0.3, 0.3, STEEL_DK);
  // A red tool chest on wheels.
  onWall(b, 'n', 0.5, 0.3, 0.6, 1.2, 1.1, 0.6, '#b8281f');
  for (let i = 0; i < 4; i++) onWall(b, 'n', 0.5, 0.0, 0.25 + i * 0.25, 1.0, 0.03, 0.62, '#d8d8d8');

  // North-east: the roller shutter, half up, a strip of daylight under it.
  onWall(b, 'n', 9, 0.02, 4.0, 6, 3.6, 0.06, '#9aa0a6');
  for (let i = 0; i < 14; i++) onWall(b, 'n', 9, 0.06, 2.4 + i * 0.25, 6, 0.04, 0.03, '#7a8088');
  onWall(b, 'n', 9, 0.02, 1.1, 6, 2.2, 0.02, '#20242a');
  glow.box(5.8, 0.06, 0.4, 9, 0.02, -ROOM + 0.4, '#f4e4c0');

  // West wall: steel shelving with tyres stacked, boxes of parts and oil drums.
  for (const u of [-9, -3.5, 2]) {
    for (const y of [0.4, 1.4, 2.4, 3.4]) onWall(b, 'w', u, 0.1, y, 4.6, 0.06, 1.0, STEEL);
    for (const du of [-2.25, 2.25]) onWall(b, 'w', u + du, 0.1, 1.9, 0.08, 3.8, 1.0, '#2f6b9a');
    for (let k = 0; k < 4; k++) onWall(b, 'w', u - 1.6 + k * 1.05, 0.55, 0.9, 0.95, 0.32, 0.32, k % 2 ? '#7a6a4a' : '#a0703a');
  }
  // Tyres: stacks of four leaning by the shelves.
  for (let s = 0; s < 3; s++) {
    for (let k = 0; k < 4; k++) {
      const g = new THREE.TorusGeometry(0.36, 0.14, 6, 12);
      g.rotateX(Math.PI / 2);
      b.add(g, TYRE, -ROOM + 1.2, 0.14 + k * 0.28, 6.5 + s * 1.1, 0, 0, 0);
    }
  }
  for (let i = 0; i < 3; i++) b.cylinder(0.3, 0.9, -ROOM + 1.0, 0.45, -13 + i * 0.7, ['#2e6fb7', '#c8281f', '#3f7a4a'][i]!, 10);

  // East wall: the office behind glass, a desk, a calendar, a chair.
  onWall(b, 'e', -6, 0.02, 1.5, 7, 3.0, 0.04, '#cfc6b4');
  onWall(b, 'e', -6, 1.4, 0.75, 2.2, 0.08, 1.0, WOOD);
  onWall(b, 'e', -6, 2.2, 0.45, 0.5, 0.9, 0.5, '#2a2a2e');
  onWall(b, 'e', -7.5, 0.06, 2.0, 0.6, 0.8, 0.02, '#e8e4da');
  // The glass front with its frame: posts every 1.4 m and a rail on top.
  const gx = ROOM - 3.2;
  for (let z = -9.5; z <= -2.49; z += 1.4) b.box(0.08, 3.0, 0.08, gx, 1.5, z, STEEL_DK);
  b.box(0.1, 0.1, 7.1, gx, 3.0, -6, STEEL_DK);
  b.box(0.1, 0.25, 7.1, gx, 0.12, -6, STEEL_DK);
  glass.box(0.03, 2.75, 7.0, gx, 1.5, -6, '#9fc3d8');
  for (const z of [-9.4, -2.6]) b.box(3.2, 3.0, 0.08, ROOM - 1.6, 1.5, z, WALL_LOW);

  // East, nearer the camera's path: a two-post lift with a hatchback up on it.
  const lx = 8.4;
  const lz = -8.4;
  for (const dz of [-1.8, 1.8]) {
    b.box(0.35, 3.6, 0.35, lx, 1.8, lz + dz, '#2f6b9a');
    b.box(1.6, 0.12, 0.2, lx, 1.55, lz + dz * 0.85, STEEL_DK);
  }
  b.box(0.5, 0.2, 3.9, lx, 3.55, lz, '#2f6b9a');
  // The car on the lift, its wheels off (they lean against a post).
  b.rbox(1.7, 0.55, 3.8, lx, 1.95, lz, '#c9c2b2', 0.12);
  b.rbox(1.5, 0.5, 1.9, lx, 2.45, lz + 0.2, '#c9c2b2', 0.1);
  b.box(1.44, 0.4, 1.8, lx, 2.42, lz + 0.2, '#2a3440');
  for (const dz of [-1.25, 1.25]) for (const s of [-1, 1]) b.box(0.18, 0.2, 0.18, lx + s * 0.72, 1.62, lz + dz, STEEL_DK);
  for (let k = 0; k < 2; k++) {
    const g = new THREE.TorusGeometry(0.3, 0.12, 6, 12);
    b.add(g, TYRE, lx - 0.4, 0.42, lz - 3.0 + k * 0.32, 0, 0.3, 0.12);
  }

  // Round the turntable, low enough that the camera above never loses the ride behind them:
  // a rolling tool chest with a drawer out, a stack of new tyres, a trolley jack, oil drums, jerry
  // cans, a creeper board and a pressure gauge on its hose.
  b.box(1.1, 0.95, 0.55, -4.6, 0.52, -3.4, '#b8281f', 0, 0.5, 0);
  b.box(1.0, 0.04, 0.5, -4.5, 0.75, -3.0, '#d8d8d8', 0, 0.5, 0);
  for (const dx of [-0.42, 0.42]) for (const dz of [-0.2, 0.2]) b.cylinder(0.05, 0.08, -4.6 + dx * 0.88 + dz * 0.48, 0.04, -3.4 - dx * 0.48 + dz * 0.88, BLACK, 6);
  for (let k = 0; k < 4; k++) {
    const g = new THREE.TorusGeometry(0.34, 0.13, 6, 14);
    g.rotateX(Math.PI / 2);
    b.add(g, TYRE, 4.9, 0.13 + k * 0.26, 2.6, 0, 0, 0);
  }
  b.box(0.45, 0.2, 1.1, 4.2, 0.12, -3.6, '#c8281f', 0, -0.4, 0);
  b.box(0.06, 0.06, 1.2, 4.0, 0.4, -4.4, STEEL, 0.5, -0.4, 0);
  for (const [x, z, c] of [[-5.2, 2.2, '#2e6fb7'], [-5.8, 2.9, '#3f7a4a']] as Array<[number, number, string]>) {
    b.cylinder(0.3, 0.88, x, 0.44, z, c, 12);
    b.cylinder(0.31, 0.03, x, 0.3, z, '#2a2a2e', 12);
    b.cylinder(0.31, 0.03, x, 0.62, z, '#2a2a2e', 12);
  }
  for (let k = 0; k < 3; k++) b.box(0.18, 0.46, 0.34, -1.2 + k * 0.24, 0.23, 4.6, k === 1 ? '#3f7a4a' : '#c8281f');
  b.box(0.5, 0.06, 1.0, 1.8, 0.1, 4.8, '#2a2a2e', 0, 0.6, 0);
  b.box(0.06, 0.06, 1.6, 2.6, 0.03, 4.2, '#1a1a1c', 0, 1.1, 0);

  // South (behind the camera's start): a hydraulic jack, a parts trolley, a compressor.
  b.box(0.5, 0.25, 1.4, -4, 0.15, ROOM - 2, '#c8281f');
  b.box(0.08, 0.08, 1.4, -4, 0.55, ROOM - 2.8, STEEL, 0.6, 0, 0);
  b.box(1.0, 0.8, 0.6, 3, 0.4, ROOM - 1.3, '#3f7a4a');
  b.cylinder(0.32, 0.9, 5, 0.45, ROOM - 1.2, '#c8281f', 12);

  // The turntable: a steel disc with tread plate, a hazard-striped rim and a black skirt.
  table.surface = 0;
  table.cylinder(TABLE_R + 0.12, 0.02, 0, 0.01, 0, BLACK, 48);
  table.cylinder(TABLE_R, TABLE_H - 0.02, 0, 0.02 + (TABLE_H - 0.02) / 2, 0, STEEL, 48);
  // Tread plate: short raised bars in a herringbone, kept off the very edge.
  for (let x = -TABLE_R + 0.3; x < TABLE_R - 0.2; x += 0.34) {
    for (let z = -TABLE_R + 0.3; z < TABLE_R - 0.2; z += 0.34) {
      if (Math.hypot(x, z) > TABLE_R - 0.35) continue;
      const turn = (Math.round(x / 0.34) + Math.round(z / 0.34)) % 2 ? 0.7 : -0.7;
      table.box(0.16, 0.012, 0.045, x, TABLE_H + 0.004, z, '#a3aab2', 0, turn, 0);
    }
  }
  // Stripes round the edge, on a ring that stands just proud of the plate.
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = TABLE_R + 0.05;
    table.box(0.08, TABLE_H + 0.01, (Math.PI * 2 * r) / n + 0.01, Math.cos(a) * r, (TABLE_H + 0.01) / 2, Math.sin(a) * r, i % 2 ? YELLOW : BLACK, 0, -a, 0);
  }
  // A steel ring round the hub, and a soft warm spot on the floor round the table (a lamp right above).
  table.cylinder(0.5, 0.016, 0, TABLE_H + 0.008, 0, STEEL_DK, 16);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.RingGeometry(TABLE_R + 0.3 + i * 0.5, TABLE_R + 0.8 + i * 0.5, 40);
    g.rotateX(-Math.PI / 2);
    b.add(g, ['#8f877a', '#857e73', '#7c766d'][i]!, 0, 0.01, 0);
  }

  // Hanging lamps: shades on chains, bright undersides, and pools of light under them.
  const lamps: Array<[number, number]> = [[0, 0], [-8, -9], [8, -9], [-9, 7], [9, 8], [0, -13]];
  for (const [x, z] of lamps) {
    b.box(0.02, 2.0, 0.02, x, WALL_H - 1.0, z, '#2a2a2e');
    const shade = new THREE.ConeGeometry(0.55, 0.45, 12, 1, true);
    b.add(shade, '#3f4a40', x, WALL_H - 2.2, z);
    glow.cylinder(0.42, 0.04, x, WALL_H - 2.44, z, '#fff1cc', 12);
    if (x === 0 && z === 0) continue;
    const pool = new THREE.CircleGeometry(2.2, 16);
    pool.rotateX(-Math.PI / 2);
    b.add(pool, '#8a8274', x, 0.005, z);
  }
  // A lit sign over the shutter and fluorescent strips along the tool wall.
  glow.box(3.2, 0.5, 0.04, 9, 6.3, -ROOM + 0.05, '#f2c230');
  glow.box(2.8, 0.18, 0.05, 9, 6.3, -ROOM + 0.08, '#2a2a2e');
  for (const u of [-9, -3]) glow.box(2.4, 0.07, 0.07, u, 4.3, -ROOM + 0.3, '#f4fbff');

  return { main: b.build(), table: table.build(), glow: glow.build(), glass: glass.build(), trusses: trusses.build() };
}

/**
 * Makes a material skip whatever lies close to the line from the camera to `target` (the ride), so
 * a roof beam the orbiting camera looks down past never cuts across the car. Returns the target
 * to move each frame.
 */
export function cutLineOfSight(mat: THREE.Material, radius: number): THREE.Vector3 {
  const target = new THREE.Vector3();
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCutR = { value: radius };
    shader.uniforms.uCutTarget = { value: target };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCutW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCutW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCutR;\nuniform vec3 uCutTarget;\nvarying vec3 vCutW;')
      .replace(
        'void main() {',
        `void main() {
  vec3 seg = uCutTarget - cameraPosition;
  float t = clamp(dot(vCutW - cameraPosition, seg) / dot(seg, seg), 0.0, 1.0);
  if (distance(vCutW, cameraPosition + seg * t) < uCutR) discard;`,
      );
  };
  mat.customProgramCacheKey = () => `cutlos${radius}`;
  return target;
}
