import * as THREE from 'three';
import type { Rng } from '../core/rng';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';
import { conePine, PINE_DEEP, PINE_LIME } from './flora';

/**
 * Roadside ground detail for the open road: the Western Ghats basalt cliff, the forest on top of
 * it, scrub on the valley slope and the stones and leaf litter on a shoulder. Everything goes
 * into the block's one merged geometry, so it costs triangles but no extra draw calls.
 */

const pick = <T,>(rng: Rng, a: readonly T[]): T => a[Math.floor(rng.next() * a.length)]!;

function mixHex(a: string, b: string, k: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
}

// Weathered basalt, warmed toward the stylised taupe of the art direction: sunlit faces read
// sandy-mauve, shaded ones fall to cool blue through the grade.
const BASALT = ['#9c897e', '#8f7b71', '#a6948a', '#857168'];
const MOSS = ['#3a5a2e', '#44663a', '#33522b', '#4c6e3a'];
const CANOPY = ['#2f5a2a', '#3a6a30', '#2a4f26', '#44753a', '#355f2c'];

const HILLS = ['#6f7d52', '#7d8558', '#5f6e4a'];

/**
 * A far hill: a broad foot steepening to a rounded top, its sides folded into spurs with darker,
 * greener gullies between them.
 */
export function farHill(b: GeoBuilder, rng: Rng, x: number, z: number): void {
  const [h, r, top] = [rng.range(14, 26), rng.range(17, 25), rng.range(2, 6)];
  const col = pick(rng, HILLS);
  if (GeoBuilder.lowDetail) {
    b.cylinder(r, h, x, h / 2 - 1, z, col, 7, top);
    return;
  }
  // Longer along the road than across it, a second shoulder lower down, spurs that run out at the foot.
  const [s1, s2, s3] = [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)];
  const [rings, seg] = GeoBuilder.leafFine ? [9, 30] : [7, 20];
  const long = rng.range(1.15, 1.5);
  const by = rng.chance(0.5) ? 1 : -1;
  const g = new THREE.CylinderGeometry(1, 1, 1, seg, rings, true);
  const p = g.getAttribute('position');
  const cols = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const [slope, gully, crest, rock] = [new THREE.Color(col), new THREE.Color(col).multiplyScalar(0.5).lerp(new THREE.Color('#2f4a2c'), 0.45), new THREE.Color(col).lerp(new THREE.Color('#b0a678'), 0.35), new THREE.Color('#6f665a')];
  for (let i = 0; i < p.count; i++) {
    const [ring, k] = [Math.floor(i / (seg + 1)), i % (seg + 1)];
    const a = ((k % seg) / seg) * Math.PI * 2;
    // From the crest (0) down to the foot (1); the first ring closes the top.
    const t = Math.max(0, ring - 1) / (rings - 1);
    const fold = 0.55 * Math.sin(a * 3 + s1 + t) + 0.34 * Math.sin(a * 5 + s2 + t * 1.6) + 0.3 * Math.sin(a * 9 + s3 - t * 2) * (0.4 + t);
    const rad = ring === 0 ? 0 : (top + (r - top) * t ** 1.35) * (1 + fold * 0.24 * (0.4 + t * 0.6));
    const shoulder = Math.max(0, Math.cos(a - (by * Math.PI) / 2)) ** 3;
    const [px, pz] = [Math.cos(a) * rad, -Math.sin(a) * rad * long - by * shoulder * r * 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.25))];
    const y = ring === 0 ? h * 1.02 : h * (1 - t) * (1 + 0.09 * Math.sin(a * 2 + s2) + 0.07 * fold * Math.sin(t * Math.PI)) - 1;
    p.setXYZ(i, x + px, y, z + pz);
    // Scrub fills the gullies; bare rock shows on the ribs near the top.
    c.copy(slope).lerp(gully, THREE.MathUtils.clamp(-fold * 1.2 + 0.1, 0, 1) * (0.35 + t * 0.65)).lerp(crest, (1 - t) ** 2 * 0.6).lerp(rock, THREE.MathUtils.clamp(fold * 1.4 - 0.5, 0, 0.7) * (1 - t));
    c.toArray(cols, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const was = b.surface;
  b.surface = Surf.Rock;
  b.addPainted(g);
  b.surface = was;
}

/**
 * A hill of the Sahyadri: grass slopes and steep bands of black rock by turns, a level top with a smaller
 * one on it. The outline is worn into spurs and gullies, so no edge runs straight.
 */
function trapHill(b: GeoBuilder, rng: Rng, x: number, y0: number, z: number, r: number, h1: number, r2: number, h2: number, falls = Number.NaN): void {
  // From the foot up: how far out (of r), how high (of h1, then of h2), and what lies there.
  const rock = mixHex(pick(rng, BASALT), '#57564e', 0.45);
  const [grass, moss] = [pick(rng, ['#66774a', '#5c7044', '#6f7d52']), pick(rng, MOSS)];
  const q = r2 / r;
  const rows: Array<[number, number, string]> = [
    [1.28, -1, grass], [1.06, h1 * 0.2, grass], [0.98, h1 * 0.4, moss], [0.95, h1 * 0.41, rock], [0.9, h1 * 0.56, rock], [0.86, h1 * 0.575, grass],
    [0.74, h1 * 0.74, moss], [0.72, h1 * 0.75, rock], [0.67, h1 * 0.98, rock], [0.63, h1, grass], [q * 1.12, h1 + h2 * 0.16, moss],
    [q * 1.02, h1 + h2 * 0.2, rock], [q * 0.9, h1 + h2 * 0.9, rock], [q * 0.8, h1 + h2, moss], [0, h1 + h2 * 1.06, grass],
  ];
  const low = GeoBuilder.lowDetail;
  const SEG = low ? 14 : 30;
  const [s1, s2, s3] = [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)];
  const fold = (a: number, v: number): number => 0.5 * Math.sin(a * 3 + s1) + 0.3 * Math.sin(a * 7 + s2 + v * 0.02) + 0.22 * Math.sin(a * 13 + s3);
  const [pos, col]: [number[], number[]] = [[], []];
  const c = new THREE.Color();
  const deep = new THREE.Color('#2c3426');
  const point = (i: number, k: number): [number, number, number] => {
    const [out, up] = rows[i]!;
    const a = ((k % SEG) / SEG) * Math.PI * 2;
    const f = fold(a, up);
    const rad = out * r * (1 + f * 0.13);
    return [x + Math.cos(a) * rad, y0 + up + (i > 0 && i < rows.length - 1 ? Math.sin(a * 4 + s2) * 0.9 + f * 0.7 : 0), z - Math.sin(a) * rad];
  };
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < SEG; k++) {
    for (const [di, dk] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] as const) {
      pos.push(...point(i + di, k + dk));
      const a = (((k + dk) % SEG) / SEG) * Math.PI * 2;
      // (A band keeps its own colour right to its edge.)
      c.set(rows[i + 1]![2] === rock && rows[i]![2] === rock ? rock : rows[i + di]![2] === rock ? moss : rows[i + di]![2]);
      c.lerp(deep, Math.max(0, -fold(a, rows[i + di]![1])) * 0.55);
      c.multiplyScalar(0.94 + 0.1 * Math.sin(a * 9 + i * 2.1));
      col.push(c.r, c.g, c.b);
    }
  }
  if (Number.isFinite(falls)) {
    // Water off the big top, down over every band and slope to the foot, wider where it breaks.
    const k0 = Math.round((falls / (Math.PI * 2)) * SEG);
    const [across, away] = [new THREE.Vector3(Math.sin(falls), 0, Math.cos(falls)), new THREE.Vector3(Math.cos(falls), 0, -Math.sin(falls))];
    const at = (i: number, s: number): number[] => {
      const p = point(i, k0);
      const w = (0.45 + (9 - i) * 0.1) * s;
      return [p[0] + across.x * w + away.x * 0.3, p[1] + 0.25, p[2] + across.z * w + away.z * 0.3];
    };
    for (let i = 0; i < 9; i++) {
      pos.push(...at(i, 1), ...at(i, -1), ...at(i + 1, -1), ...at(i, 1), ...at(i + 1, -1), ...at(i + 1, 1));
      c.set(rows[i]![2] === rock ? '#f2f7f8' : '#d3dfe2');
      for (let q = 0; q < 6; q++) col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  b.addPainted(g);
}

/**
 * One lava layer of a cutting, 6 m deep, as it shows from the road: basalt that has split into upright
 * columns, each set a little back or forward, the cracks between them dark and the tops weathered pale.
 * Only what can be seen is built: the face, its top and its two ends (true, so neighbours can overlap).
 */
function rockFace(b: GeoBuilder, side: number, x: number, y: number, h: number, w: number, cz: number, col: string, seed: number, lean: number): void {
  const fine = GeoBuilder.leafFine;
  const [cols, rows] = fine ? [6, 4] : [4, 3];
  const hash = (i: number, j: number): number => {
    const v = Math.sin(i * 12.9898 + j * 78.233 + seed * 4.13) * 43758.5453;
    return v - Math.floor(v);
  };
  const [pos, rgb]: [number[], number[]] = [[], []];
  const [base, c] = [new THREE.Color(col), new THREE.Color()];
  const [dark, pale] = [base.clone().multiplyScalar(0.62), base.clone().lerp(new THREE.Color('#a89a86'), 0.3)];
  // How far the rock stands out (towards the road) at a corner of the grid; nothing at the two ends.
  const out = (i: number, j: number): number => (i === 0 || i === cols ? 0 : (hash(i, 0) - 0.55) * 0.5 + (hash(i, j + 1) - 0.5) * 0.16);
  // The columns are not of one width, and lean on each other.
  const at = (i: number, j: number): THREE.Vector3 => {
    const u = i === 0 || i === cols ? i / cols : (i + (hash(i, 40) - 0.5) * 0.6 + (hash(i, j + 50) - 0.5) * 0.16) / cols;
    const v = j === 0 || j === rows ? j / rows : (j + (hash(i, j + 90) - 0.5) * 0.5) / rows;
    return new THREE.Vector3(side * (-3 - out(i, j)), (v - 0.5) * h, (u - 0.5) * w);
  };
  const tri = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, shade: (v: THREE.Vector3) => THREE.Color): void => {
    for (const v of side < 0 ? [p, q, r] : [p, r, q]) {
      pos.push(v.x, v.y, v.z);
      shade(v).toArray(rgb, rgb.length);
    }
  };
  const tone = (v: THREE.Vector3): THREE.Color => {
    const forward = -side * v.x - 3;
    const up = v.y / h + 0.5;
    return c.copy(base).lerp(dark, Math.min(0.85, Math.max(0, -forward * 3.2)) + (1 - up) * 0.18).lerp(pale, Math.max(0, forward) * 1.6 + up * 0.25);
  };
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const [p, q, r, s] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    // The crease goes whichever way it falls.
    if (hash(i, j + 130) > 0.5) [tri(p, r, q, tone), tri(p, s, r, tone)];
    else [tri(p, s, q, tone), tri(q, s, r, tone)];
  }
  const flat = (): THREE.Color => c.copy(base);
  const corner = (dx: number, up: number, e: number): THREE.Vector3 => new THREE.Vector3(side * dx, up * h * 0.5, e * w * 0.5);
  for (const e of [-1, 1]) {
    const [p, q, r, s] = [corner(-3, -1, e), corner(3, -1, e), corner(3, 1, e), corner(-3, 1, e)];
    if (e < 0) [tri(p, r, q, flat), tri(p, s, r, flat)];
    else [tri(p, q, r, flat), tri(p, r, s, flat)];
  }
  for (let i = 0; i < cols; i++) {
    const [p, q] = [at(i, rows), at(i + 1, rows)];
    const [r, s] = [new THREE.Vector3(side * 3, h / 2, q.z), new THREE.Vector3(side * 3, h / 2, p.z)];
    tri(p, r, q, flat);
    tri(p, s, r, flat);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.rotateZ(lean).translate(side * (x + 3), y + h / 2, cz);
  g.computeVertexNormals();
  b.addPainted(g);
}

/** One stretch of cliff as it was built: its middle, its width, and each tier's face (metres out) and top. */
export interface CliffFace {
  z: number;
  w: number;
  tiers: Array<[number, number]>;
}

/**
 * Deccan trap basalt: the rock comes in flat lava layers, so the cliff is a stack of tiers, each
 * stepped back a little from the one below, moss and ferns on every ledge, dark seeps of
 * monsoon water down the face and a forest on top. Seen from the driver's camera the top is most
 * of what shows, so the top is a broken canopy of tree crowns, not a flat slab.
 *
 * `x0` is the cliff foot's distance from the road centre; `side` is -1 (left) or 1 (right).
 */
export function ghatCliff(b: GeoBuilder, rng: Rng, side: number, x0: number, len: number): CliffFace[] {
  const faces: CliffFace[] = [];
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
    const face: CliffFace = { z: cz, w: seg, tiers: [] };
    faces.push(face);
    const base = pick(rng, BASALT);
    for (let t = 0; t < tiers; t++) {
      const h = rng.range(2.6, 4.6);
      const col = mixHex(base, t % 2 ? '#b8a698' : '#6e5a52', rng.range(0.1, 0.35));
      b.surface = Surf.Rock;
      // Each lava layer: a faceted slab with a weathered, overhanging lip.
      // Each tier a little longer than the one below: they lean, so equal ends would touch and flicker.
      const lean = side * rng.range(-0.04, 0.02);
      if (GeoBuilder.lowDetail) b.box(6, h, seg + 0.25 + t * 0.04, side * (x + 3), y + h / 2, cz, col, 0, 0, lean);
      else rockFace(b, side, x, y, h, seg + 0.25 + t * 0.04, cz, col, z * 5.1 + t, lean);
      // A thin darker band where layers meet.
      b.box(0.12, 0.22, seg + 0.1, side * (x - 0.02), y + h - 0.1, cz, mixHex(col, '#4a3a38', 0.45));
      y += h;
      face.tiers.push([x, y]);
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
        const fz = cz + rng.range(-seg / 2, seg / 2) * 0.8;
        // Young pines root in the ledges too, so the cliff face reads as forested from the road.
        if (GeoBuilder.leafFine && rng.chance(0.55)) conePine(b, rng, side * (x + step * 0.5), y + 0.1, fz, rng.range(0.6, 1.0), rng.chance(0.35) ? PINE_LIME : PINE_DEEP);
        else {
          b.surface = Surf.Leaf;
          b.sway = 0.4;
          b.puff(rng.range(0.35, 0.65), side * (x + step * 0.5), y + 0.2, fz, pick(rng, MOSS), 0.6, z * 3 + t + f);
        }
      }
      b.sway = 0;
      x += step;
    }
    // Boulders fallen to the foot.
    if (rng.chance(0.45)) {
      b.surface = Surf.Rock;
      b.blob(rng.range(0.35, 0.8), side * (x0 + 0.1), 0.15, cz + rng.range(-seg / 3, seg / 3), pick(rng, BASALT), 0.65);
    }

    // The forest on top: a soil band, then a broken canopy of crowns at different heights.
    b.surface = Surf.Grass;
    b.box(8, 0.3, seg + 0.2, side * (x + 4), y + 0.1, cz, '#3c5a2c');
    // A hill-pine forest on top: dark blue-green cones packed close, a few sunlit lime ones at
    // the cliff edge, and now and then a broadleaf crown for variety.
    const fine = GeoBuilder.leafFine;
    // Phones (Low, coarse leaves) get a thinner forest.
    const pines = fine ? 4 + Math.floor(rng.range(0, 3)) : 2 + Math.floor(rng.range(0, 2));
    for (let c = 0; c < pines; c++) {
      const px = x + rng.range(0.5, 7);
      const edgeSide = px < x + 1.6;
      conePine(b, rng, side * px, y + 0.2, cz + rng.range(-seg / 2, seg / 2), rng.range(1.3, 2.2), edgeSide && rng.chance(0.4) ? PINE_LIME : PINE_DEEP);
    }
    if (rng.chance(0.3)) {
      // Seen far up and small from the road: the 20-face puff is plenty.
      GeoBuilder.leafFine = false;
      b.surface = Surf.Leaf;
      b.sway = 1;
      const col = pick(rng, CANOPY);
      b.puff(rng.range(1.2, 1.8), side * (x + rng.range(1, 6)), y + rng.range(1, 2), cz + rng.range(-seg / 2, seg / 2), col, 0.75, z * 7);
      b.sway = 0;
    }
    GeoBuilder.leafFine = fine;
    b.sway = 0;
    // Behind, the hill keeps rising.
    b.surface = Surf.Rock;
    b.box(8, y + 10, seg + 0.26, side * (x + 11), (y + 10) / 2 - 0.5, cz, mixHex(base, '#3c5a2c', 0.45));
    z += seg;
  }
  b.surface = was;
  return faces;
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
export function fieldDetail(b: GeoBuilder, rng: Rng, side: number, x0: number, len: number, leaf: readonly string[], dry: boolean, village = false): void {
  // With a hamlet on this side, the bushes and stones keep behind the houses and its own haystacks stand in.
  const near = village ? 12.5 : 11;
  const was = b.surface;
  b.surface = Surf.Leaf;
  b.sway = 0.5;
  for (let i = 0; i < 6; i++) {
    b.puff(rng.range(0.45, 0.95), side * (x0 + rng.range(near, 19)), 0.25, -rng.range(0, len), dry ? pick(rng, ['#6a6a34', '#7a7038', '#5a6030']) : pick(rng, leaf), 0.7, i * 17 + x0);
  }
  b.sway = 0;
  b.surface = Surf.Rock;
  for (let i = 0; i < 3; i++) {
    b.blob(rng.range(0.2, 0.5), side * (x0 + rng.range(near, 20)), 0.05, -rng.range(0, len), pick(rng, ['#7a746a', '#8a8070', '#6a645a']), 0.6);
  }
  if (rng.chance(0.3) && !village) {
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

const PADDY = ['#6f9a3a', '#7aa842', '#62903a', '#86b04a', '#5a8634'];

/**
 * The valley side of a ghat road, the way the Sahyadris fall away from the Kasara and Bhor ghats:
 * a grass verge, a dark basalt lip, then the drop in lava tiers (dark rock faces, green ledges,
 * trees clinging to them) down to monsoon paddy fields 26 m below with bunds, a stream and a
 * hamlet now and then, and across the valley flat-topped hills banded with rock, waterfalls
 * running off their tops. The ground plane lies on the valley floor (renderer3d setMap).
 */
export function ghatValley(b: GeoBuilder, rng: Rng, side: number, edge: number, len: number, leaf: readonly string[]): void {
  const was = b.surface;
  // Verge and lip.
  b.surface = Surf.Grass;
  b.box(2.6, 0.3, len, side * (edge + 1.7), -0.25, -len / 2, '#5c6e3e', 0, 0, side * 0.18);
  b.surface = Surf.Rock;
  for (let z = 0; z < len; z += 2) b.blob(rng.range(0.5, 0.9), side * (edge + 3.1 + rng.range(-0.2, 0.3)), -0.7, -z - rng.range(0.3, 1.6), pick(rng, BASALT), 0.6);
  // The tiers: each a rock face down to a ledge, the face jagged along the road.
  const tiers = [
    { x: 3.4, top: -0.6, h: 7.0, ledge: 3.6 },
    { x: 7.4, top: -7.6, h: 7.4, ledge: 4.2 },
    { x: 12.0, top: -15.0, h: 6.6, ledge: 4.0 },
    { x: 16.4, top: -21.6, h: 4.6, ledge: 5.0 },
  ];
  for (const t of tiers) {
    let z = 0;
    let n = 0;
    let jut = rng.range(-0.5, 0.5);
    while (z < len) {
      const seg = Math.min(len - z, rng.range(2.4, 5));
      // Each stretch of face stands clearly in or out from the last, never level with it.
      if (n > 0) jut = jut > 0 ? jut - rng.range(0.25, 0.7) : jut + rng.range(0.25, 0.7);
      const x = side * (edge + t.x + jut);
      // Segments overlap a little so no gap shows; a different height each keeps the overlaps
      // from sharing a plane (and flickering). The block's own ends stay flush.
      const zs = z === 0 ? 0 : z - 0.15;
      const ze = Math.min(len, z + seg + 0.15);
      const zc = -(zs + ze) / 2;
      const dl = ze - zs;
      const dy = (n % 3) * 0.04;
      b.surface = Surf.Rock;
      b.crag(1.4 + (n % 3) * 0.06, t.h, dl, x, t.top - t.h / 2 + dy, zc, pick(rng, BASALT), n * 7.7 + t.x);
      // A thin pale band where one lava flow sits on the next, and a dark wet seep.
      b.box(1.45 + (n % 2) * 0.04, 0.25, dl + 0.02, x, t.top - t.h * rng.range(0.35, 0.65), zc, '#bba99b');
      if (rng.chance(0.3)) b.box(1.62, t.h * 0.8, 0.5, x, t.top - t.h * 0.45, -z - rng.range(0.4, seg - 0.4), '#5a4a46');
      // The ledge below the face: soil, moss and grass.
      b.surface = Surf.Grass;
      b.box(t.ledge, 0.35, dl, side * (edge + t.x + jut + 0.55 + t.ledge / 2), t.top - t.h - 0.1 + dy, zc, pick(rng, MOSS));
      z += seg;
      n++;
    }
    // Pines and scrub on the ledge.
    b.surface = Surf.Leaf;
    for (let i = 0; i < 4; i++) {
      const lx = side * (edge + t.x + 1.4 + rng.range(0.4, t.ledge - 0.4));
      const ly = t.top - t.h + 0.1;
      const lz = -rng.range(0.5, len - 0.5);
      if (rng.chance(GeoBuilder.leafFine ? 0.7 : 0.35)) conePine(b, rng, lx, ly, lz, rng.range(1.1, 1.9), rng.chance(0.25) ? PINE_LIME : PINE_DEEP);
      else {
        b.surface = Surf.Leaf;
        b.puff(rng.range(0.5, 0.9), lx, ly + 0.4, lz, pick(rng, leaf), 0.6, i * 5 + t.x);
      }
    }
  }
  // Valley floor: paddy plots with earth bunds, a stream, a hamlet.
  const floor = -25.95;
  b.surface = Surf.Grass;
  for (let px = 22; px < 64; ) {
    const step = rng.range(7, 11);
    const w = step - 0.6;
    let z = 0;
    let i = 0;
    while (z < len) {
      const pz = Math.min(len - z, rng.range(6, 12));
      // Plots a hand's height apart, so neighbours never share a plane.
      b.box(w, 0.06, pz - 0.5, side * (edge + px + 0.3 + w / 2), floor + (i % 2) * 0.02, -z - pz / 2, pick(rng, PADDY));
      if (z + pz < len - 0.4) b.box(w, 0.12, 0.3, side * (edge + px + 0.3 + w / 2), floor + 0.04, -z - pz, '#7a6248');
      z += pz;
      i++;
    }
    b.box(0.3, 0.12, len - 0.02, side * (edge + px), floor + 0.05, -len / 2, '#7a6248');
    px += step;
  }
  b.surface = Surf.Generic;
  // The valley river: deep blue water between pale gravel banks, angled across the fields.
  if (rng.chance(0.7)) {
    const sx = side * (edge + rng.range(28, 48));
    const w = rng.range(3, 5);
    const ry = rng.range(-0.25, 0.25);
    b.surface = Surf.Sand;
    b.box(w + 1.6, 0.05, len + 1, sx, floor + 0.07, -len / 2, '#b7ad8f', 0, ry, 0);
    b.surface = Surf.Generic;
    b.box(w, 0.05, len + 1.02, sx, floor + 0.1, -len / 2, '#3b5f86', 0, ry, 0);
    // A paler ribbon where the current runs over shallows.
    b.box(w * 0.3, 0.05, len + 1.04, sx + side * w * 0.12, floor + 0.12, -len / 2, '#5a7fa2', 0, ry, 0);
  }
  if (rng.chance(0.3)) {
    const hx = side * (edge + rng.range(30, 55));
    const hz = -rng.range(5, len - 5);
    for (let i = 0; i < 3; i++) {
      const x = hx + side * i * 4.5;
      const z = hz + rng.range(-3, 3);
      b.box(3.6, 2.2, 4.6, x, floor + 1.1, z, '#c9b79a');
      b.cylinder(3.3, 1.3, x, floor + 2.85, z, '#a8452a', 4, 0.2);
    }
  }
  // Across the valley: a flat-topped hill, banded with rock, a waterfall off its top.
  if (rng.chance(0.65)) {
    const hx = side * (edge + rng.range(64, 84));
    const hz = -rng.range(4, len - 4);
    const r = rng.range(16, 24);
    const h1 = rng.range(26, 40);
    const base = floor;
    const r2 = r * rng.range(0.45, 0.6);
    const h2 = rng.range(6, 12);
    b.surface = Surf.None;
    trapHill(b, rng, hx, base, hz, r, h1, r2, h2, rng.chance(0.6) ? (side > 0 ? Math.PI : 0) + rng.range(-0.4, 0.4) : Number.NaN);
    b.surface = Surf.Leaf;
    for (let i = 0; i < 6; i++) conePine(b, rng, hx + rng.range(-r2, r2) * 0.65, base + h1 + h2 - 0.3, hz + rng.range(-r2, r2) * 0.65, rng.range(2, 3.2));
  }
  b.surface = was;
}
