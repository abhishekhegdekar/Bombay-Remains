import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { GeoBuilder } from './geo';
import { chhatri, ribDome, bayWall, Wall, type Opening } from './masonry';
import { Surf } from './surfaces';

/**
 * The Taj Mahal Palace on Apollo Bunder, after the real one: grey stone with white bands, oriel
 * windows climbing the front under little domes, towers at the corners with an open gallery on top,
 * a tiled roof with gables, and the great red dome on its drum. No photographs, no models: bays of
 * wall from masonry.ts.
 */

const STONE = '#a8988a';
const STONE_WARM = '#b5a48f';
const TRIM = '#e6dfd0';
const RED = '#94392a';
const TILES = '#8a4436';

/** The ground floor and the five over it, metres. */
const GROUND = 5.2;
const FLOOR = 4.16;
const TOP = GROUND + 5 * FLOOR;
const WIDTH = 84;
const DEPTH = 22;

const ARCADE: Opening = { w: 2.05, sill: 0.02, spring: 2.7, head: 'pointed' };
const TALL: Opening = { w: 1.3, sill: 0.85, spring: 2.45, head: 'pointed' };
const ROUND: Opening = { w: 1.2, sill: 0.9, spring: 2.4, head: 'round' };
const SLIM: Opening = { w: 0.8, sill: 0.8, spring: 2.5, head: 'pointed' };

/** An oriel up four floors: five sides of an octagon standing out of the wall, a dome on top. */
function oriel(wall: Wall, rng: Rng, x: number): void {
  const r = 1.5;
  const w = 2 * r * Math.tan(Math.PI / 8);
  const y0 = GROUND + 0.1;
  const floors = 4;
  for (let i = -1; i <= 1; i++) {
    const a = (i * Math.PI) / 4;
    const side = new Wall(rng, STONE_WARM, TRIM);
    for (let f = 0; f < floors; f++) {
      side.bay(0, f * FLOOR, w, FLOOR, SLIM, 0.75, 0.2);
      side.course(0, f * FLOOR + 0.1, w + 0.12, 0.34, 0.16);
    }
    side.place(wall.b, wall.glow, x + Math.sin(a) * r, y0, Math.cos(a) * r, a);
  }
  wall.b.surface = Surf.Rock;
  // It rests on a stepped corbel, and ends in an eave, a drum and a little dome.
  wall.b.add(new THREE.CylinderGeometry(r * 1.12, 0.3, 1.5, 8).rotateY(Math.PI / 8), TRIM, x, y0 - 0.75, 0.05);
  const top = y0 + floors * FLOOR;
  wall.b.add(new THREE.CylinderGeometry(r * 1.4, r * 1.12, 0.35, 8).rotateY(Math.PI / 8), TRIM, x, top + 0.17, 0);
  wall.b.add(new THREE.CylinderGeometry(r * 0.98, r * 1.02, 0.7, 8).rotateY(Math.PI / 8), STONE_WARM, x, top + 0.7, 0);
  ribDome(wall.b, x, top + 1.05, 0, r * 0.98, r * 1.15, RED, 8, 0.7);
}

/** One storey-high gable on the roof's edge, with a window in it. */
function gable(wall: Wall, x: number, y: number): void {
  const { b } = wall;
  const w = 3;
  wall.bay(x, y, w, 2.7, { w: 1.1, sill: 0.4, spring: 1.5, head: 'round' }, 0.7, 0.3, TRIM);
  for (const s of [-1, 1]) b.box(0.05, 2.7, 1.9, x + (s * w) / 2, y + 1.35, -0.95, TRIM);
  const peak = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.25, 0), new THREE.Vector2(w / 2 + 0.25, 0), new THREE.Vector2(0, 1.7)]);
  b.add(new THREE.ExtrudeGeometry(peak, { depth: 0.35, bevelEnabled: false }), TRIM, x, y + 2.7, -0.3);
  // Its own little roof, running back into the big one.
  const was = b.surface;
  b.surface = Surf.Tile;
  for (const s of [-1, 1]) b.box(2.5, 0.12, 3.6, x + s * 0.9, y + 3.6, -1.9, TILES, 0, 0, -s * 0.77);
  b.surface = Surf.None;
  b.lathe([[0.001, 0], [0.16, 0], [0.05, 0.25], [0.14, 0.45], [0.012, 1]], x, y + 4.35, -0.1, TRIM, 1, 6);
  b.surface = was;
}

/** A run of the front between the middle and a tower: nine bays, two of them oriels. */
function run(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number, w: number): void {
  const wall = new Wall(rng, STONE, TRIM);
  const n = 9;
  const bw = w / n;
  for (let i = 0; i < n; i++) {
    const bx = -w / 2 + bw * (i + 0.5);
    const out = i === 2 || i === 6;
    wall.bay(bx, 0, bw, GROUND, ARCADE, 0.95, 1.2, STONE_WARM);
    for (let f = 0; f < 5; f++) {
      const y = GROUND + f * FLOOR;
      if (out && f < 4) {
        wall.b.box(bw, FLOOR, 0.1, bx, y + FLOOR / 2, -0.05, STONE);
        continue;
      }
      wall.bay(bx, y, bw, FLOOR, f === 4 ? ROUND : TALL, 0.55);
      if (f < 4 && (i === 0 || i === 4 || i === 8)) wall.balcony(bx, y + 0.72, 2.1);
    }
    if (out) oriel(wall, rng, bx);
    // Pilasters between the bays.
    if (i) wall.b.box(0.34, TOP - GROUND, 0.16, -w / 2 + bw * i, (TOP + GROUND) / 2, 0.06, STONE_WARM);
  }
  bands(wall, w);
  for (const i of [0, 4, 8]) gable(wall, -w / 2 + bw * (i + 0.5), TOP + 0.75);
  wall.place(b, glow, x, 0, z);
}

/** The white bands between floors, and the cornice on its blocks with a parapet over it. */
function bands(wall: Wall, w: number): void {
  wall.course(0, GROUND, w, 0.55, 0.5, true);
  for (let f = 1; f < 5; f++) wall.course(0, GROUND + f * FLOOR, w, 0.32, 0.2);
  wall.course(0, TOP, w, 0.8, 0.85, true);
  const { b } = wall;
  b.box(w, 0.12, 0.2, 0, TOP + 1.2, 0.4, TRIM);
  const step = GeoBuilder.facade ? 0.5 : 1.5;
  for (let x = -w / 2 + 0.25; x < w / 2; x += step) b.box(0.12, 0.8, 0.12, x, TOP + 0.75, 0.4, TRIM);
}

/** A corner tower: eight sides of windows, an open gallery at the top and a red dome over it. */
function tower(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number): void {
  const r = 4;
  const w = 2 * r * Math.tan(Math.PI / 8);
  const tall = TOP + FLOOR;
  b.surface = Surf.Rock;
  b.add(new THREE.CylinderGeometry((r - 0.55) / Math.cos(Math.PI / 8), (r - 0.55) / Math.cos(Math.PI / 8), tall, 8).rotateY(Math.PI / 8), STONE, x, tall / 2, z);
  for (let i = -2; i <= 2; i++) {
    const a = (i * Math.PI) / 4;
    const side = new Wall(rng, STONE, TRIM);
    side.bay(0, 0, w, GROUND, ARCADE, 0.9, 0.4, STONE_WARM);
    for (let f = 0; f < 6; f++) {
      side.bay(0, GROUND + f * FLOOR, w, FLOOR, f === 5 ? ROUND : TALL, 0.6);
      side.course(0, GROUND + f * FLOOR, w + 0.25, f ? 0.32 : 0.55, 0.25);
    }
    if (i % 2 === 0) for (const f of [1, 3]) side.balcony(0, GROUND + f * FLOOR + 0.72, 2.2);
    side.course(0, tall, w + 0.6, 0.8, 0.8, true);
    side.place(b, glow, x + Math.sin(a) * r, 0, z + Math.cos(a) * r, a);
  }
  b.surface = Surf.Rock;
  b.add(new THREE.CylinderGeometry(r * 1.24, r * 1.24, 0.3, 8).rotateY(Math.PI / 8), TRIM, x, tall + 0.5, z);
  chhatri(b, x, tall + 0.6, z, r * 0.78, 5, STONE_WARM, TRIM, RED, 0.5);
  glow.add(new THREE.CylinderGeometry(1.1, 1.1, 0.1, 10), '#c98a50', x, tall + 5.2, z);
}

/** The middle of the front: six bays standing forward, the porch before it, the great dome over it. */
function middle(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number): void {
  const w = 16.8;
  const out = 1.8;
  const tall = TOP + 0.9;
  const wall = new Wall(rng, STONE_WARM, TRIM);
  for (let i = 0; i < 6; i++) {
    const bx = -w / 2 + 2.8 * (i + 0.5);
    wall.bay(bx, 0, 2.8, GROUND, ARCADE, 1, 1.2);
    for (let f = 0; f < 5; f++) {
      wall.bay(bx, GROUND + f * FLOOR, 2.8, FLOOR, f === 4 ? ROUND : TALL, 0.7);
      if (f && f < 4) wall.balcony(bx, GROUND + f * FLOOR + 0.72, 2.2);
    }
  }
  bands(wall, w);
  wall.place(b, glow, x, 0, z + out);
  b.surface = Surf.Rock;
  for (const s of [-1, 1]) b.box(0.5, tall, out + 0.4, x + s * (w / 2 - 0.25), tall / 2, z + out / 2 - 0.25, STONE_WARM);
  // The square base of the dome, with a pavilion at each corner.
  b.box(w, 3.6, 14, x, tall + 0.2, z - 5.4, STONE_WARM);
  b.box(w + 0.8, 0.4, 14.8, x, tall + 2, z - 5.4, TRIM);
  for (const s of [-1, 1]) for (const dz of [1, -11.6]) chhatri(b, x + s * (w / 2 - 1), tall + 2.2, z + dz - 0.2, 1.05, 2.5, STONE_WARM, TRIM, RED);
  // The drum: tall lit windows between white posts.
  const dr = 6.1;
  const sides = 16;
  const dw = 2 * dr * Math.tan(Math.PI / sides);
  const y = tall + 2.2;
  const cz = z - 5.4;
  b.add(new THREE.CylinderGeometry(dr - 0.35, dr - 0.35, 5, 16), STONE, x, y + 2.5, cz);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    if (Math.cos(a) < -0.5) continue;
    const side = new Wall(rng, STONE_WARM, TRIM);
    side.bay(0, 0, dw, 4.6, { w: 1.15, sill: 0.8, spring: 2.7, head: 'round' }, 0.85, 0.25);
    side.b.box(0.24, 4.6, 0.3, dw / 2, 2.3, 0.08, TRIM);
    side.place(b, glow, x + Math.sin(a) * dr, y, cz + Math.cos(a) * dr, a);
  }
  b.add(new THREE.CylinderGeometry(dr * 1.16, dr * 1.04, 0.5, 32), TRIM, x, y + 4.8, cz);
  b.add(new THREE.CylinderGeometry(dr * 1.02, dr * 1.06, 0.8, 32), TRIM, x, y + 5.4, cz);
  ribDome(b, x, y + 5.7, cz, dr * 1.02, 8, RED, 16, 0.25);
  chhatri(b, x, y + 13.4, cz, 0.95, 2.2, TRIM, TRIM, RED);
  porch(b, glow, x, z + out);
}

/** The carriage porch: three arches wide, a balustrade on its roof, lamps under it, steps up to the doors. */
function porch(b: GeoBuilder, glow: GeoBuilder, x: number, z: number): void {
  const [w, h, d] = [11.4, 4.9, 4.6];
  const o: Opening = { w: 2.7, sill: 0.02, spring: 2.6, head: 'pointed' };
  const arch = (bw: number, op: Opening, ax: number, az: number, ry: number): void => {
    b.add(bayWall(bw, h, op, 0.5), STONE_WARM, ax, 0, az, 0, ry, 0);
    const back = 0.49;
    b.add(bayWall(bw, h, op, 0.01), STONE_WARM, ax - Math.sin(ry) * back, 0, az - Math.cos(ry) * back, 0, ry + Math.PI, 0);
  };
  b.surface = Surf.Rock;
  for (const i of [-1, 0, 1]) arch(w / 3, o, x + (i * w) / 3, z + d, 0);
  for (const s of [-1, 1]) arch(d, { ...o, w: 3.1, spring: 2.4 }, x + (s * w) / 2, z + d / 2, (s * Math.PI) / 2);
  b.box(w + 0.7, 0.45, d + 0.5, x, h + 0.2, z + d / 2 + 0.1, TRIM);
  b.box(w + 0.4, 0.12, 0.2, x, h + 1.4, z + d, TRIM);
  for (let k = -w / 2; k <= w / 2 + 0.01; k += 0.42) b.box(0.13, 0.95, 0.13, x + k, h + 0.9, z + d, TRIM);
  b.surface = Surf.Tile;
  for (let i = 0; i < 3; i++) b.box(7 - i * 0.5, 0.16, 0.5, x, 0.08 + i * 0.16, z + 1.6 - i * 0.45, '#cfc4b2');
  b.surface = Surf.None;
  for (const i of [-1, 0, 1]) {
    glow.add(new THREE.CylinderGeometry(0.28, 0.16, 0.36, 8), '#ffd9a0', x + (i * w) / 3, h - 0.75, z + d / 2);
    b.box(0.03, 0.5, 0.03, x + (i * w) / 3, h - 0.3, z + d / 2, '#6a5030');
  }
}

/** The palace: X is the middle of its front, `face` the front's z. */
export function tajPalace(b: GeoBuilder, glow: GeoBuilder, rng: Rng, X: number, face: number): void {
  const was = b.surface;
  b.surface = Surf.Rock;
  // The mass behind the walls.
  b.box(WIDTH - 1, TOP, DEPTH - 1.5, X, TOP / 2, face - DEPTH / 2 - 0.55, '#5a5048');
  const inner = 8.4;
  const outer = WIDTH / 2 - 7.1;
  for (const s of [-1, 1]) {
    run(b, glow, rng, X + (s * (inner + outer)) / 2, face, outer - inner);
    tower(b, glow, rng, X + s * (WIDTH / 2 - 3.4), face - 2.6);
  }
  middle(b, glow, rng, X, face);
  // The end that is seen past the tower, from the Gateway's side.
  const end = new Wall(rng, STONE, TRIM);
  const w = DEPTH - 6;
  for (let i = 0; i < 5; i++) {
    const bx = -w / 2 + (w / 5) * (i + 0.5);
    end.bay(bx, 0, w / 5, GROUND, ARCADE, 0.8, 0.45, STONE_WARM);
    for (let f = 0; f < 5; f++) end.bay(bx, GROUND + f * FLOOR, w / 5, FLOOR, f === 4 ? ROUND : TALL, 0.5);
    if (i % 2) for (const f of [0, 2]) end.balcony(bx, GROUND + f * FLOOR + 0.72, 2.1);
  }
  bands(end, w);
  end.place(b, glow, X + WIDTH / 2, 0, face - 6 - w / 2, Math.PI / 2);
  // The tiled roof, hipped, between the towers.
  b.surface = Surf.Tile;
  const roof = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(3.6, 4.2), new THREE.Vector2(DEPTH - 5.2, 4.2), new THREE.Vector2(DEPTH - 1.4, 0)]);
  const long = WIDTH - 10;
  b.add(new THREE.ExtrudeGeometry(roof, { depth: long, bevelEnabled: false }), TILES, X - long / 2, TOP + 0.35, face - 0.6, 0, Math.PI / 2, 0);
  b.surface = Surf.None;
  b.box(long, 0.18, 0.3, X, TOP + 4.6, face - 4.2, TRIM);
  for (let k = -long / 2; k <= long / 2; k += 3.1) if (Math.abs(k) > 9) b.lathe([[0.001, 0], [0.1, 0], [0.04, 0.2], [0.1, 0.36], [0.012, 0.9]], X + k, TOP + 4.6, face - 4.2, TRIM, 1, 6);
  b.surface = was;
}

/** The tower wing beside the old hotel: tall and pale, a loggia at the foot and arches at the crown. */
export function tajTower(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number): void {
  const [W, D, H] = [30, 18, 70];
  const was = b.surface;
  b.surface = Surf.Concrete;
  const pale = '#cfc4b0';
  b.box(W - 0.8, H, D - 0.8, x, H / 2, z, '#7a7266');
  const pane: Opening = { w: 2, sill: 0.75, spring: 2.55, head: 'flat' };
  const fh = 3.25;
  for (const [w, n, ry, ox, oz] of [[W, 10, 0, 0, D / 2], [D, 6, Math.PI / 2, W / 2, 0]] as const) {
    const wall = new Wall(rng, pale, '#e8e0d0', Surf.Concrete);
    wall.plain = true;
    const bw = w / n;
    for (let k = 0; k < n; k++) {
      const bx = -w / 2 + bw * (k + 0.5);
      wall.bay(bx, 0, bw, 5, { w: 2.2, sill: 0.02, spring: 2.6, head: 'pointed' }, 0.8);
      for (let f = 0; f < 19; f++) wall.bay(bx, 5 + f * fh, bw, fh, pane, 0.38, 0.35);
      wall.bay(bx, 5 + 19 * fh, bw, 4, { w: 2, sill: 0.6, spring: 1.9, head: 'pointed' }, 0.5);
      wall.b.box(0.3, H - 6, 0.35, bx + bw / 2, H / 2 + 2, 0.1, '#ded4c2');
    }
    for (let f = 0; f <= 19; f++) wall.b.box(w, 0.28, 0.5, 0, 5 + f * fh + 0.15, 0.15, '#ded4c2');
    wall.course(0, 5 + 19 * fh + 4, w + 0.8, 0.8, 0.9);
    wall.place(b, glow, x + ox, 0, z + oz, ry);
  }
  b.box(10, 5, 8, x + 3, H + 2.5, z - 2, pale);
  b.cylinder(1.6, 2.6, x - 8, H + 1.3, z, '#5a5a5e', 12);
  b.surface = was;
}

const COATS = ['#c2a478', '#a88f78', '#b98f78', '#c9b48e', '#9d9282', '#a9886a', '#bfae98'];

/** An old block of the waterfront: a shaded arcade, tall windows, balconies some people have closed in, a roof with its tanks. */
export function waterfrontBlock(b: GeoBuilder, glow: GeoBuilder, rng: Rng, x: number, z: number, w: number, near: boolean): void {
  const coat = COATS[rng.int(0, COATS.length)]!;
  const trim = rng.chance(0.5) ? '#e2d8c4' : '#d0c2aa';
  const wall = new Wall(rng, coat, trim, Surf.Plaster);
  wall.plain = !near;
  const n = Math.max(3, Math.round(w / rng.range(2.7, 3.4)));
  const bw = w / n;
  const floors = rng.int(3, 7);
  const [gh, fh] = [4.4, rng.range(3.4, 3.9)];
  const o: Opening = { w: rng.range(1.1, 1.5), sill: 0.75, spring: 2.35, head: (['round', 'pointed', 'flat'] as const)[rng.int(0, 3)]! };
  const door: Opening = { w: bw * 0.72, sill: 0.02, spring: 2.5, head: o.head === 'flat' ? 'round' : o.head };
  const [from, to] = [rng.int(0, n - 1), rng.int(1, 4)];
  for (let i = 0; i < n; i++) {
    const bx = -w / 2 + bw * (i + 0.5);
    wall.bay(bx, 0, bw, gh, door, 0.25, 0.7);
    for (let f = 0; f < floors; f++) {
      const y = gh + f * fh;
      wall.bay(bx, y, bw, fh, o, 0.34);
      if (i >= from && i < from + to) wall.balcony(bx, y + 0.62, bw * 0.96);
      else if (near && rng.chance(0.2)) wall.b.box(o.w + 0.5, 0.07, 0.7, bx, y + 3.05, 0.35, '#7a5a44', 0.3);
    }
  }
  const top = gh + floors * fh;
  for (let f = 0; f < floors; f++) wall.course(0, gh + f * fh, w, 0.3, 0.2);
  wall.course(0, top, w + 0.4, 0.7, 0.7, true);
  wall.b.box(w, 0.9, 0.25, 0, top + 0.75, -0.1, coat);
  wall.place(b, glow, x, 0, z);
  const was = b.surface;
  b.surface = Surf.Plaster;
  const d = 13;
  b.box(w - 0.05, top, d - 0.8, x, top / 2, z - d / 2 - 0.4, coat);
  for (const s of [-1, 1]) for (let f = 0; f < floors; f++) b.box(0.08, 1.5, 1.1, x + (s * w) / 2, gh + f * fh + 1.6, z - 4 - (f % 2) * 3.5, '#2a2c31');
  b.box(3, 2.6, 3.4, x + w * 0.2, top + 1.3, z - 6, coat);
  b.surface = Surf.None;
  for (let i = rng.int(1, 4); i > 0; i--) b.cylinder(0.8, 1.4, x - w * 0.38 + i * 1.9, top + 1.1, z - 4, '#23252a', 10);
  b.surface = was;
}
