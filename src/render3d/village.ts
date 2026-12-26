import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { GeoBuilder } from './geo';
import type { Placer } from './placement';
import { Surf } from './surfaces';

/**
 * Villages along the highway, in the stylised look of the overhaul: small Maharashtrian houses
 * on stone plinths, walls in bright pastel limewash, Mangalore-tile roofs with deep eaves, a
 * shaded veranda (the otta) on wooden posts, blue window frames, a tulsi planter out front,
 * haystacks and a cattle shed. Everything merges into the street block (no extra draw calls).
 */

const pick = <T,>(rng: Rng, a: readonly T[]): T => a[Math.floor(rng.next() * a.length)]!;

const WALLS = ['#e8d9a8', '#c9dcb4', '#a8cbd6', '#e6b8a0', '#f0e6d2', '#d9c6e8', '#f2d27a'] as const;
const TILES = ['#b5502e', '#a4462a', '#c0603a', '#9a4028'] as const;
const FRAMES = ['#2f6fa8', '#2a8a7a', '#7a3a8a', '#3a5aa0'] as const;

/** A pitched tile roof over w × d (ridge along x), eaves at y, with overhang and a ridge cap. */
function tileRoof(b: GeoBuilder, w: number, d: number, y: number, col: string, pitch = 0.42): void {
  const half = d / 2 + 0.45;
  const run = half / Math.cos(pitch);
  const rise = Math.tan(pitch) * half;
  b.surface = Surf.Tile;
  for (const s of [-1, 1]) {
    b.box(w + 0.9, 0.1, run, 0, y + rise / 2, (s * half) / 2, col, s * pitch, 0, 0);
    // The darker underside of the eave, so the overhang reads from below.
    b.box(w + 0.86, 0.02, 0.5, 0, y - 0.05 + 0.2 * Math.tan(pitch), s * (half - 0.25), '#5a3a2a', s * pitch, 0, 0);
    // Tile courses: darker lines across the slope, so the roof reads as tiles from the drive camera.
    const dark = new THREE.Color(col).multiplyScalar(0.72).getStyle();
    if (GeoBuilder.leafFine) for (const f of [0.3, 0.55, 0.8]) {
      const u = run * f;
      b.box(w + 0.9, 0.05, 0.07, 0, y + rise - Math.sin(pitch) * u + 0.06, s * Math.cos(pitch) * u, dark, s * pitch, 0, 0);
    }
  }
  b.surface = Surf.Generic;
  b.box(w + 0.95, 0.12, 0.2, 0, y + rise + 0.03, 0, '#7a3020');
  // Gable ends: a triangle of wall under each end of the roof.
  const g = new THREE.CylinderGeometry(1, 1, 0.1, 3).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
  g.scale(1, rise / 1.5, (d / 2) / 0.866);
  for (const s of [-1, 1]) {
    const gg = g.clone();
    b.add(gg, '#d8c8a0', s * (w / 2 - 0.02), y + rise / 3, 0);
  }
  g.dispose();
}

/**
 * One village house, built facing +z at the origin of `b` (the caller turns it to face the road).
 * `night` lights a window into `glow`.
 */
function house(b: GeoBuilder, glow: GeoBuilder, rng: Rng, night: boolean): { hw: number; hl: number } {
  const w = rng.range(4.2, 5.8);
  const d = rng.range(3.4, 4.4);
  const h = rng.range(2.3, 2.7);
  const wall = pick(rng, WALLS);
  const frame = pick(rng, FRAMES);
  const was = b.surface;
  // Stone plinth, a step up to the veranda.
  b.surface = Surf.Rock;
  b.box(w + 0.4, 0.35, d + 1.9, 0, 0.17, 0.75, '#a99a86');
  b.box(1.2, 0.17, 0.4, 0, 0.08, d / 2 + 1.9, '#9a8b78');
  // Walls in limewash, a darker dado band along the foot.
  b.surface = Surf.Plaster;
  b.box(w, h, d, 0, 0.35 + h / 2, 0, wall);
  b.box(w + 0.02, 0.45, d + 0.02, 0, 0.35 + 0.22, 0, new THREE.Color(wall).multiplyScalar(0.78).getStyle());
  // Door and two windows on the front.
  b.surface = Surf.Wood;
  b.box(0.9, 1.75, 0.06, 0, 0.35 + 0.88, d / 2 + 0.02, '#5a3a22');
  b.box(1.06, 0.1, 0.08, 0, 0.35 + 1.8, d / 2 + 0.03, frame);
  for (const sx of [-1, 1]) {
    const wx = sx * w * 0.34;
    b.box(0.72, 0.72, 0.06, wx, 0.35 + 1.35, d / 2 + 0.03, frame);
    if (night && rng.chance(0.6)) glow.box(0.56, 0.56, 0.05, wx, 0.35 + 1.35, d / 2 + 0.06, '#ffcf7a');
    else b.box(0.56, 0.56, 0.05, wx, 0.35 + 1.35, d / 2 + 0.05, '#23303c');
    // Bars across the window.
    if (GeoBuilder.leafFine) for (const k of [-0.15, 0.15]) b.box(0.03, 0.56, 0.03, wx + k, 0.35 + 1.35, d / 2 + 0.09, '#2a2a2e');
  }
  tileRoof(b, w, d, 0.35 + h, pick(rng, TILES));
  // The veranda: a lean-to of the same tiles on four wooden posts.
  const vd = 1.7;
  b.surface = Surf.Wood;
  for (const px of [-w / 2 + 0.2, -w / 5, w / 5, w / 2 - 0.2]) b.cylinder(0.07, h - 0.35, px, 0.35 + (h - 0.35) / 2, d / 2 + vd - 0.15, '#6a4a2e', 6);
  b.box(w + 0.1, 0.12, 0.14, 0, 0.35 + h - 0.32, d / 2 + vd - 0.15, '#5a3a22');
  b.surface = Surf.Tile;
  b.box(w + 0.5, 0.08, vd + 0.5, 0, 0.35 + h - 0.12, d / 2 + vd / 2 + 0.15, pick(rng, TILES), 0.2, 0, 0);
  b.surface = was;
  return { hw: w / 2 + 0.5, hl: (d + 2.4) / 2 };
}

/** One such house by itself, facing the road, a tulsi before it. */
export function villageHouse(b: GeoBuilder, glow: GeoBuilder, rng: Rng, side: number, x: number, z: number, night: boolean): void {
  const [hb, hg] = [new GeoBuilder(), new GeoBuilder()];
  const size = house(hb, hg, rng, night);
  const m = new THREE.Matrix4().makeRotationY((-side * Math.PI) / 2 + rng.range(-0.1, 0.1)).setPosition(x, 0, z);
  for (const [from, to] of [[hb, b], [hg, glow]] as const) {
    const g = from.build();
    if (g.getAttribute('position')?.count) to.addBuilt(g, m);
    g.dispose();
  }
  tulsi(b, x - side * (size.hl + 1.3), z + rng.range(1.4, 2));
}

/** An abandoned farm tractor, built at the origin facing -z: big rear wheels, red bonnet, rust. */
export function tractor(b: GeoBuilder, rng: Rng): void {
  const paint = pick(rng, ['#c8341e', '#d0582a', '#3a64a8', '#b8b2a4']);
  const tyre = '#232326';
  const hub = paint === '#3a64a8' ? '#c8c2b4' : '#d8b040';
  const wheel = (r: number, w: number, x: number, y: number, z: number): void => {
    b.surface = Surf.Generic;
    b.add(new THREE.CylinderGeometry(r, r, w, 12), tyre, x, y, z, 0, 0, Math.PI / 2);
    b.add(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.04, 10), hub, x, y, z, 0, 0, Math.PI / 2);
  };
  wheel(0.75, 0.42, -0.78, 0.75, 0.6);
  wheel(0.75, 0.42, 0.78, 0.75, 0.6);
  // One front tyre has gone flat, so it sits lower and the whole machine leans.
  wheel(0.38, 0.22, -0.55, 0.38, -1.45);
  wheel(0.34, 0.22, 0.55, 0.32, -1.45);
  b.surface = Surf.None;
  b.box(0.72, 0.62, 1.7, 0, 1.0, -0.75, paint);
  b.box(0.6, 0.5, 0.08, 0, 0.98, -1.62, '#3a3a3e');
  b.box(0.5, 0.3, 1.9, 0, 0.6, -0.6, '#4a4a4e');
  for (const sx of [-1, 1]) b.box(0.46, 0.08, 1.3, sx * 0.78, 1.56, 0.6, paint);
  b.box(0.42, 0.1, 0.42, 0, 1.38, 0.7, '#2e2e32');
  b.box(0.42, 0.42, 0.08, 0, 1.6, 0.92, '#2e2e32');
  b.cylinder(0.04, 0.7, 0, 1.55, 0.15, '#2e2e32', 6);
  b.add(new THREE.TorusGeometry(0.2, 0.025, 4, 12), '#2e2e32', 0, 1.9, 0.12, Math.PI / 2.6, 0, 0);
  b.cylinder(0.05, 0.75, 0.24, 1.65, -1.1, '#2a2622', 6);
  // Rust coming through the paint.
  b.surface = Surf.Generic;
  b.box(0.74, 0.18, 0.4, 0, 0.8, -1.2, '#7a4a2a');
  b.box(0.2, 0.08, 0.5, -0.78, 1.61, 0.5, '#7a4a2a');
}

/** A tulsi planter: a small painted pedestal with the holy basil growing out of the top. */
function tulsi(b: GeoBuilder, x: number, z: number): void {
  b.surface = Surf.Plaster;
  b.box(0.5, 0.75, 0.5, x, 0.37, z, '#e8e0d0');
  b.box(0.6, 0.08, 0.6, x, 0.78, z, '#c0603a');
  b.surface = Surf.Leaf;
  b.puff(0.28, x, 0.98, z, '#3f7a34', 0.9, x * 3 + z);
  b.surface = Surf.Generic;
}

/**
 * A hamlet of two or three houses in the fields on one side of the highway, turned to face the
 * road, with a tulsi planter, haystacks and sometimes a cattle shed. `x0` is the field's edge
 * (signed by `side`); houses stand 6 to 8 m past it, inside the drive camera's view. Returns how many
 * houses found room.
 */
export function hamlet(b: GeoBuilder, glow: GeoBuilder, rng: Rng, side: number, x0: number, len: number, placer: Placer, night: boolean): number {
  const n = 2 + Math.floor(rng.range(0, 2));
  const ry = -side * Math.PI / 2;
  let built = 0;
  for (let i = 0; i < n; i++) {
    const hb = new GeoBuilder();
    const hg = new GeoBuilder();
    const size = house(hb, hg, rng, night);
    const x = side * (x0 + rng.range(6, 7.5));
    const z = -((i + 0.5) / n) * len + rng.range(-1.5, 1.5);
    // Turned to face the road, the footprint's width runs along z.
    const spot = placer.place({ x, z, hw: size.hl, hl: size.hw, yaw: 0 }, 'house', { dx: side * 2, dz: 1.5, steps: 3 }, 0.6);
    if (!spot) {
      hb.build().dispose();
      hg.build().dispose();
      continue;
    }
    const m = new THREE.Matrix4().compose(new THREE.Vector3(spot.x, 0, spot.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry + rng.range(-0.12, 0.12), 0)), new THREE.Vector3(1, 1, 1));
    const g = hb.build();
    b.addBuilt(g, m);
    g.dispose();
    const gg = hg.build();
    if (gg.getAttribute('position')?.count) glow.addBuilt(gg, m);
    gg.dispose();
    // Out front, toward the road: the tulsi planter.
    tulsi(b, spot.x - side * (size.hl + 1.4), spot.z + (rng.chance(0.5) ? 1 : -1) * rng.range(1.3, 1.8));
    built++;
  }
  if (built === 0) return 0;
  // Haystacks and a cattle shed behind the houses.
  b.surface = Surf.Grass;
  for (let i = 0; i < 2; i++) {
    const hx = side * (x0 + rng.range(13, 16));
    const hz = -rng.range(3, len - 3);
    b.add(new THREE.ConeGeometry(1.2, 2.4, 9).translate(0, 1.2, 0), '#c8a45a', hx, 0, hz);
    b.cylinder(0.04, 0.6, hx, 2.6, hz, '#5a4a3a', 5);
  }
  // An abandoned tractor in the field beside the houses, left where its owner fled.
  if (rng.chance(0.55) && GeoBuilder.leafFine) {
    const tx = side * (x0 + rng.range(12.3, 13.5));
    const tz = -rng.range(3, len - 3);
    if (placer.fits({ x: tx, z: tz, hw: 1.3, hl: 1.3, yaw: 0 })) {
      placer.reserve({ x: tx, z: tz, hw: 1.3, hl: 1.3, yaw: 0 }, 'tractor');
      const tb = new GeoBuilder();
      tractor(tb, rng);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(tx, 0, tz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03, rng.range(-0.9, 0.9) + (rng.chance(0.5) ? Math.PI : 0), 0.04)), new THREE.Vector3(1, 1, 1));
      const g = tb.build();
      b.addBuilt(g, m);
      g.dispose();
    }
  }
  if (rng.chance(0.5)) {
    const sx = side * (x0 + rng.range(14, 17));
    const sz = -rng.range(4, len - 4);
    b.surface = Surf.Wood;
    for (const dx of [-1.6, 1.6]) for (const dz of [-1.2, 1.2]) b.cylinder(0.08, 2, sx + dx, 1, sz + dz, '#5a4028', 6);
    b.surface = Surf.Grass;
    b.box(4, 0.18, 3.2, sx, 2.05, sz, '#b89a5a', 0.12, 0, 0);
  }
  b.surface = Surf.Generic;
  return built;
}

const SHOP_WALLS = ['#e9c46a', '#8ecae6', '#f4a3a8', '#e8d4b0', '#f2e8cf', '#c9a0dc', '#f6bd60'] as const;
const AWNINGS: ReadonlyArray<readonly [string, string]> = [['#2a9d8f', '#f2efe6'], ['#e76f51', '#f6e7c8'], ['#3a6ea5', '#e8eef2'], ['#d62828', '#f7d08a'], ['#6a994e', '#f2efe6']];

/** Puts a shop board from the sign atlas on a face: w × h, centred at (x, y, z), facing the road. */
export type BoardFn = (w: number, h: number, x: number, y: number, z: number, side: number) => void;

/**
 * The edge of a highway town: a terrace of three or four small shops on a concrete apron facing
 * the road (kirana, chai, tyre repair), each with its rolling shutter, a striped awning, a painted
 * board over it and, on some, a room upstairs with a black water tank on the roof. The outbreak
 * shut most of them; one stands open and, at night, lit. `x0` is the field's edge; the shop fronts
 * stand 3 m past it. Returns false when the terrace found no room.
 */
export function shopRow(b: GeoBuilder, glow: GeoBuilder, rng: Rng, side: number, x0: number, len: number, placer: Placer, night: boolean, board?: BoardFn): boolean {
  const n = 3 + (rng.chance(0.5) ? 1 : 0);
  const widths = Array.from({ length: n }, () => rng.range(3.6, 4.6));
  const run = widths.reduce((a, w) => a + w, 0);
  const depth = 5;
  const face = side * (x0 + 3);
  const cx = face + side * depth / 2;
  const z0 = -rng.range(1.5, Math.max(1.6, len - run - 1.5));
  if (!placer.fits({ x: cx, z: z0 - run / 2, hw: depth / 2 + 0.3, hl: run / 2 + 0.3, yaw: 0 })) return false;
  placer.reserve({ x: face + side * (depth / 2 - 1.5), z: z0 - run / 2, hw: depth / 2 + 1.5, hl: run / 2 + 0.3, yaw: 0 }, 'shops');
  const was = b.surface;
  // The apron between the shoulder and the shop fronts.
  b.surface = Surf.Concrete;
  b.box(3.0, 0.12, run + 1, side * (x0 + 1.53), 0.06, z0 - run / 2, '#b9b2a4');
  b.box(0.12, 0.15, run + 1.04, side * (x0 - 0.08), 0.075, z0 - run / 2, '#8e877a');
  const open = rng.int(0, n);
  let z = z0;
  for (let i = 0; i < n; i++) {
    const w = widths[i]!;
    const cz = z - w / 2;
    const h = rng.range(3.5, 3.9);
    const wall = pick(rng, SHOP_WALLS);
    b.surface = Surf.Plaster;
    b.box(depth, h, w - 0.04, cx, h / 2, cz, wall);
    // Pilasters between the shops and a roof slab with a lip over the front.
    b.box(0.3, h + 0.1, 0.3, face - side * 0.1, (h + 0.1) / 2, z - 0.02, '#e6dfd2');
    b.surface = Surf.Concrete;
    b.box(depth + 0.6, 0.18, w + 0.1, cx - side * 0.3, h + 0.09, cz, '#cfc8ba');
    // Rolling shutter in its frame, ribbed; the open one shows a lit counter inside.
    const sw = w - 0.9;
    const sh = 2.2;
    b.surface = Surf.Metal;
    b.box(0.08, sh + 0.2, sw + 0.2, face - side * 0.02, (sh + 0.2) / 2, cz, '#5d6166');
    if (i === open) {
      b.box(0.06, 0.5, sw, face - side * 0.05, sh - 0.25, cz, '#8b9096');
      if (night) glow.box(0.04, sh - 0.6, sw - 0.1, face - side * 0.06, (sh - 0.6) / 2 + 0.05, cz, '#ffd690');
      else b.box(0.04, sh - 0.6, sw - 0.1, face - side * 0.06, (sh - 0.6) / 2 + 0.05, cz, '#2a2622');
      b.surface = Surf.Wood;
      b.box(0.55, 0.9, sw - 0.6, face - side * 0.4, 0.45, cz, '#8a5a34');
      // Whatever was left on the counter: jars, a crate, a stack of packets.
      if (GeoBuilder.leafFine) for (let k = 0; k < 4; k++) b.box(0.22, rng.range(0.18, 0.34), 0.22, face - side * 0.4, 1.0, cz - (sw - 0.9) / 2 + k * (sw - 0.9) / 3, pick(rng, ['#e9c46a', '#e76f51', '#2a9d8f', '#f2efe6', '#b5332e']));
      if (night) glow.box(0.05, 0.05, sw, face - side * 0.9, 0.06, cz, '#ffd690');
    } else {
      const shut = pick(rng, ['#9aa3ab', '#7f8a92', '#a89a7a', '#6f8a9a']);
      b.box(0.06, sh, sw, face - side * 0.05, sh / 2, cz, shut);
      if (GeoBuilder.leafFine) for (let k = 0.35; k < sh; k += 0.38) b.box(0.03, 0.04, sw, face - side * 0.09, k, cz, '#4a4f55');
      b.box(0.04, 0.1, 0.4, face - side * 0.11, 0.18, cz, '#2e3236');
    }
    // Striped awning, sloping down toward the road.
    const [a1, a2] = pick(rng, AWNINGS);
    b.surface = Surf.Fabric;
    const strips = 4;
    for (let s = 0; s < strips; s++) {
      b.box(1.5, 0.05, w / strips - 0.01, face - side * 0.72, 2.52, z - (s + 0.5) * (w / strips), s % 2 ? a2 : a1, 0, 0, side * 0.32);
    }
    b.box(0.03, 0.22, w - 0.02, face - side * 1.43, 2.17, cz, a1);
    // The shop's board over the awning: a painted panel, and a board from the atlas on it.
    b.surface = Surf.Wood;
    b.box(0.1, 0.66, w - 0.4, face - side * 0.07, h - 0.45, cz, pick(rng, ['#1f4e79', '#b5332e', '#2b7a4b', '#f2c230', '#3a3a3a']));
    board?.(w - 0.6, 0.52, face - side * 0.13, h - 0.45, cz, side);
    // A room upstairs on some, set back, with a window and the black water tank on its roof.
    if (rng.chance(0.45)) {
      const uh = 2.5;
      b.surface = Surf.Plaster;
      b.box(depth - 1.2, uh, w - 0.3, cx + side * 0.6, h + 0.18 + uh / 2, cz, new THREE.Color(wall).multiplyScalar(0.92).getStyle());
      const wy = h + 0.18 + 1.35;
      const lit = night && rng.chance(0.5);
      if (lit) glow.box(0.05, 0.8, 1.1, face + side * 1.17, wy, cz, '#ffcf7a');
      else b.box(0.05, 0.8, 1.1, face + side * 1.17, wy, cz, '#23303c');
      b.box(0.08, 0.1, 1.3, face + side * 1.15, wy + 0.45, cz, pick(rng, FRAMES));
      b.surface = Surf.Generic;
      b.cylinder(0.55, 1.1, cx + side * 1.2, h + 0.18 + uh + 0.55, cz, '#1e1f22', 10);
    } else {
      // A low parapet with the drain spouts showing.
      b.surface = Surf.Plaster;
      b.box(0.12, 0.45, w, face - side * 0.55, h + 0.4, cz, '#e6dfd2');
    }
    z -= w;
  }
  // Painted adverts on the two end walls, the way highway towns sell cement and tyres.
  b.surface = Surf.Plaster;
  if (GeoBuilder.leafFine) for (const [ez, dir] of [[z0, 1], [z, -1]] as const) {
    const ad = pick(rng, ['#1f6fb2', '#d62828', '#f2c230', '#2b7a4b']);
    b.box(depth - 1.4, 1.6, 0.04, cx + side * 0.2, 1.9, ez + dir * 0.03, ad);
    b.box(depth - 2.2, 0.3, 0.04, cx + side * 0.2, 2.15, ez + dir * 0.05, '#f2efe6');
    b.box(depth - 2.6, 0.18, 0.04, cx + side * 0.2, 1.55, ez + dir * 0.05, pick(rng, ['#f2efe6', '#1c1c1f']));
  }
  b.surface = was;
  return true;
}
