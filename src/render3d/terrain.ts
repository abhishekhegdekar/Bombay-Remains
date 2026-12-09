import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/**
 * Roadside ground detail for the open road: the Western Ghats basalt cliff, the forest on top of
 * it, scrub on the valley slope and the stones and leaf litter on a shoulder. Everything goes
 * into the block's one merged geometry, so it costs triangles but no extra draw calls.
 */

const pick = <T,>(rng: Rng, a: readonly T[]): T => a[Math.floor(rng.next() * a.length)]!;

function mixHex(a: string, b: string, k: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
}

const BASALT = ['#5f5952', '#6a635a', '#57524c', '#736b60'];
const MOSS = ['#3a5a2e', '#44663a', '#33522b', '#4c6e3a'];
const CANOPY = ['#2f5a2a', '#3a6a30', '#2a4f26', '#44753a', '#355f2c'];

/**
 * Deccan trap basalt: the rock comes in flat lava layers, so the cliff is a stack of tiers, each
 * stepped back a little from the one below, moss and ferns on every ledge, dark seeps of
 * monsoon water down the face and a forest on top. Seen from the driver's camera the top is most
 * of what shows, so the top is a broken canopy of tree crowns, not a flat slab.
 *
 * `x0` is the cliff foot's distance from the road centre; `side` is -1 (left) or 1 (right).
 */
export function ghatCliff(b: GeoBuilder, rng: Rng, side: number, x0: number, len: number): void {
  const was = b.surface;
  // A stone drain at the foot of the cliff, half full of gravel.
  b.surface = Surf.Concrete;
  b.box(0.5, 0.12, len, side * (x0 - 0.1), 0.02, -len / 2, '#6f6a62');
  b.surface = Surf.Sand;
  b.box(0.36, 0.06, len, side * (x0 - 0.1), 0.06, -len / 2, '#4a4640');

  let z = 0;
  while (z < len) {
    const seg = Math.min(len - z, rng.range(2.2, 4.4));
    const cz = -(z + seg / 2);
    const tiers = 3 + Math.floor(rng.range(0, 2));
    let x = x0 + rng.range(0, 0.5);
    let y = 0;
    const base = pick(rng, BASALT);
    for (let t = 0; t < tiers; t++) {
      const h = rng.range(2.6, 4.6);
      const col = mixHex(base, t % 2 ? '#8a8174' : '#4a453f', rng.range(0.1, 0.35));
      b.surface = Surf.Rock;
      // Each lava layer: a slab with a slightly rounded, overhanging lip.
      // Each tier a little longer than the one below: they lean, so equal ends would touch and flicker.
      b.box(6, h, seg + 0.25 + t * 0.04, side * (x + 3), y + h / 2, cz, col, 0, 0, side * rng.range(-0.04, 0.02));
      // A thin darker band where layers meet.
      b.box(0.12, 0.22, seg + 0.1, side * (x - 0.02), y + h - 0.1, cz, mixHex(col, '#2a2622', 0.45));
      y += h;
      // The ledge: moss and a fern or two.
      b.surface = Surf.Grass;
      const step = rng.range(0.35, 0.9);
      // It overhangs the tier below by 20 cm: the tiers lean a little, and a lip flush with one would flicker.
      b.box(step + 0.25, 0.14, seg, side * (x + step / 2 - 0.075), y + 0.05, cz, pick(rng, MOSS));
      b.surface = Surf.Leaf;
      b.sway = 0.4;
      // Fewer on Low graphics, where every leaf puff is the coarse one anyway.
      const ferns = GeoBuilder.leafFine ? 1 + Math.floor(rng.range(0, 2.4)) : 1;
      for (let f = 0; f < ferns; f++) {
        b.puff(rng.range(0.35, 0.65), side * (x + step * 0.5), y + 0.2, cz + rng.range(-seg / 2, seg / 2) * 0.8, pick(rng, MOSS), 0.6, z * 3 + t + f);
      }
      b.sway = 0;
      x += step;
    }
    // A dark wet seep running down the face.
    if (rng.chance(0.35)) {
      b.surface = Surf.Rock;
      b.box(0.06, y * 0.8, rng.range(0.3, 0.7), side * (x0 - 0.03), y * 0.45, cz + rng.range(-seg / 3, seg / 3), '#2f2c28');
    }
    // Boulders fallen to the foot.
    if (rng.chance(0.45)) {
      b.surface = Surf.Rock;
      b.blob(rng.range(0.35, 0.8), side * (x0 + 0.1), 0.15, cz + rng.range(-seg / 3, seg / 3), pick(rng, BASALT), 0.65);
    }

    // The forest on top: a soil band, then a broken canopy of crowns at different heights.
    b.surface = Surf.Grass;
    b.box(8, 0.3, seg + 0.2, side * (x + 4), y + 0.1, cz, '#3c5a2c');
    b.surface = Surf.Leaf;
    b.sway = 1;
    // From the road the canopy is seen far up and small: the 20-face puffs are plenty.
    const fine = GeoBuilder.leafFine;
    GeoBuilder.leafFine = false;
    const crowns = 3 + Math.floor(rng.range(0, 2));
    for (let c = 0; c < crowns; c++) {
      const r = rng.range(1.1, 2.1);
      const cx = x + rng.range(0.6, 6.5);
      const cy = y + rng.range(0.9, 2.4);
      const col = pick(rng, CANOPY);
      b.puff(r, side * cx, cy, cz + rng.range(-seg / 2, seg / 2), col, 0.75, z * 7 + c);
      // A sun-lit top on the bigger crowns.
      if (r > 1.6) b.puff(r * 0.55, side * cx, cy + r * 0.55, cz + rng.range(-0.4, 0.4), mixHex(col, '#b8d870', 0.35), 0.75, z + c);
    }
    // A tall trunk standing out of the canopy now and then.
    if (rng.chance(0.25)) {
      b.sway = 0;
      b.surface = Surf.Wood;
      const tx = side * (x + rng.range(1, 3));
      const tz = cz + rng.range(-seg / 3, seg / 3);
      b.add(new THREE.CylinderGeometry(0.14, 0.22, 4.2, 6).translate(0, 2.1, 0), '#5a4a3a', tx, y, tz);
      b.surface = Surf.Leaf;
      b.sway = 1;
      b.puff(1.5, tx, y + 4.6, tz, '#3f6f34', 0.7, tz);
    }
    GeoBuilder.leafFine = fine;
    b.sway = 0;
    // Behind, the hill keeps rising.
    b.surface = Surf.Rock;
    b.box(8, y + 10, seg + 0.26, side * (x + 11), (y + 10) / 2 - 0.5, cz, mixHex(base, '#3c5a2c', 0.55));
    z += seg;
  }
  b.surface = was;
}

/** Scrub and young trees clinging to the drop on the valley side of a ghat road. */
export function valleyScrub(b: GeoBuilder, rng: Rng, side: number, edge: number, len: number, leaf: readonly string[]): void {
  const was = b.surface;
  b.surface = Surf.Leaf;
  b.sway = 0.8;
  for (let i = 0; i < 7; i++) {
    const d = rng.range(1.2, 9);
    // The slope: ~0.5 rad just past the parapet, steeper beyond 6 m (see buildOpenRoad).
    const y = d < 6 ? -0.3 - d * 0.45 : -2.6 - (d - 6) * 0.88;
    b.puff(rng.range(0.6, 1.3), side * (edge + d), y + 0.3, -rng.range(0, len), pick(rng, leaf), 0.7, i * 13 + d);
  }
  b.sway = 0;
  b.surface = was;
}

/**
 * Loose stones, gravel patches and dry leaves on a shoulder strip from `x0` to `x1` (signed).
 * Small, flat and few: they break up the strip without looking like clutter.
 */
export function shoulderLitter(b: GeoBuilder, rng: Rng, x0: number, x1: number, len: number, top: number, leaves: boolean, base: string): void {
  const was = b.surface;
  const lo = Math.min(x0, x1);
  const hi = Math.max(x0, x1);
  // Darker worn patches where tyres have pushed the dust aside: soft ovals a shade under the
  // shoulder's own colour, stacked a few millimetres apart.
  b.surface = Surf.Sand;
  for (let i = 0; i < 3; i++) {
    const rx = rng.range(0.3, 0.6);
    const rz = rng.range(0.9, 2.0);
    // Flat ovals: a domed one tilts its faces, and tilted faces this close to the ground flicker.
    const g = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2).scale(rx, 1, rz);
    b.add(g, mixHex(base, '#3a3630', rng.range(0.12, 0.22)), rng.range(lo + rx, hi - rx), top + 0.004 + i * 0.003, -rng.range(rz, len - rz));
  }
  b.surface = Surf.Rock;
  for (let i = 0; i < 5; i++) {
    b.blob(rng.range(0.05, 0.12), rng.range(lo, hi), top + 0.02, -rng.range(0, len), pick(rng, ['#7a746a', '#8f877a', '#5f5a52']), 0.5);
  }
  if (leaves) {
    b.surface = Surf.Leaf;
    for (let i = 0; i < 8; i++) {
      const g = new THREE.PlaneGeometry(0.14, 0.09).rotateX(-Math.PI / 2).rotateY(rng.range(0, Math.PI));
      b.add(g, pick(rng, ['#a8783a', '#c89a4a', '#8a5a2a', '#b8a050']), rng.range(lo, hi), top + 0.016 + i * 0.001, -rng.range(0, len));
    }
  }
  b.surface = was;
}

/**
 * The open country behind a highway or coast verge: bushes and stones in the field, a haystack
 * now and then, and a ragged line of trees further back so the land doesn't end in a flat sheet.
 * `x0` is where the field starts (signed by `side`). Nothing goes nearer than 11 m past it, where
 * the dhabas and Konkan houses stand.
 */
export function fieldDetail(b: GeoBuilder, rng: Rng, side: number, x0: number, len: number, leaf: readonly string[], dry: boolean): void {
  const was = b.surface;
  b.surface = Surf.Leaf;
  b.sway = 0.5;
  for (let i = 0; i < 6; i++) {
    b.puff(rng.range(0.45, 0.95), side * (x0 + rng.range(11, 19)), 0.25, -rng.range(0, len), dry ? pick(rng, ['#6a6a34', '#7a7038', '#5a6030']) : pick(rng, leaf), 0.7, i * 17 + x0);
  }
  b.sway = 0;
  b.surface = Surf.Rock;
  for (let i = 0; i < 3; i++) {
    b.blob(rng.range(0.2, 0.5), side * (x0 + rng.range(11, 20)), 0.05, -rng.range(0, len), pick(rng, ['#7a746a', '#8a8070', '#6a645a']), 0.6);
  }
  if (rng.chance(0.3)) {
    // A haystack on a pole, the way they stand in Maharashtra fields.
    b.surface = Surf.Grass;
    const hx = side * (x0 + rng.range(12, 16));
    const hz = -rng.range(3, len - 3);
    b.add(new THREE.ConeGeometry(1.1, 2.2, 9).translate(0, 1.1, 0), dry ? '#b89a5a' : '#a8904e', hx, 0, hz);
    b.cylinder(0.04, 0.6, hx, 2.4, hz, '#5a4a3a', 5);
  }
  // The tree line, far off at the edge of the view: a trunk and one coarse crown each.
  const fine = GeoBuilder.leafFine;
  GeoBuilder.leafFine = false;
  for (let z = rng.range(1, 6); z < len; z += rng.range(7, 12)) {
    const tx = side * (x0 + rng.range(20, 30));
    const s = rng.range(0.8, 1.3);
    b.surface = Surf.Wood;
    b.add(new THREE.CylinderGeometry(0.15 * s, 0.25 * s, 2.6 * s, 5).translate(0, 1.3 * s, 0), '#5a4a3a', tx, 0, -z);
    b.surface = Surf.Leaf;
    b.sway = 1;
    b.puff(1.7 * s, tx, 3.3 * s, -z, pick(rng, leaf), 0.8, z + x0);
    b.sway = 0;
  }
  GeoBuilder.leafFine = fine;
  b.surface = was;
}
