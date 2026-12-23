import * as THREE from 'three';
import { GeoBuilder } from './geo';
import type { Rng } from '../core/rng';
import { Surf } from './surfaces';

/**
 * Trees and plants for the open road and the city verges.
 *
 * Everything here is merged into the street block, so it costs triangles but no draw calls.
 * Leaves carry a sway weight; the block material uses that same weight to give them their soft
 * backlit glow (see leafGlow in renderer3d.ts), so foliage reads as lit from within at dusk and
 * night instead of as flat green boxes.
 */

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

function mix(a: string, b: string, t: number): string {
  return '#' + tmpA.set(a).lerp(tmpB.set(b), t).getHexString();
}

function pickR<T>(rng: Rng, a: readonly T[]): T {
  return a[Math.floor(rng.next() * a.length)]!;
}

/**
 * A strip of quads folded into a shallow V along its length: one palm frond segment or a blade
 * of grass. Seen from above (the game camera) it shows a lit side and a shaded side.
 */
function foldStrip(len: number, w0: number, w1: number, fold: number): THREE.BufferGeometry {
  // Spine runs from z=0 to z=-len; the two halves dip by `fold` at their outer edges.
  const p = [
    // left half
    0, 0, 0, -w0, -fold * w0, 0, -w1, -fold * w1, -len,
    0, 0, 0, -w1, -fold * w1, -len, 0, 0, -len,
    // right half
    0, 0, 0, 0, 0, -len, w1, -fold * w1, -len,
    0, 0, 0, w1, -fold * w1, -len, w0, -fold * w0, 0,
  ];
  // Both windings, so the strip shows from above and below (the block material culls back faces).
  const n = p.length / 9;
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    p.push(p[o]!, p[o + 1]!, p[o + 2]!, p[o + 6]!, p[o + 7]!, p[o + 8]!, p[o + 3]!, p[o + 4]!, p[o + 5]!);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  return g;
}

/**
 * A coconut palm: a curved, ringed trunk and a crown of arching fronds that brighten towards
 * their tips, with a cluster of coconuts.
 */
export function palm(b: GeoBuilder, rng: Rng, x: number, z: number, lean: number): void {
  const h = rng.range(6.5, 9.5);
  const segs = 5;
  const trunk = ['#7a6248', '#6e573f', '#86705a'];
  // Curved trunk: each segment leans a little more than the last.
  let px = x;
  let py = 0;
  // Its foot spreads where it goes into the ground.
  b.add(new THREE.CylinderGeometry(0.235, 0.36, 0.42, 7, 1, true).translate(0, 0.09, 0), '#5e4a38', x, 0, z);
  const bend = lean / segs;
  for (let i = 0; i < segs; i++) {
    const a = bend * (i + 1) * 1.15;
    const sl = h / segs;
    const r0 = 0.24 - i * 0.025;
    const g = new THREE.CylinderGeometry(r0 - 0.025, r0, sl * 1.04, 7);
    g.translate(0, sl / 2, 0);
    g.rotateZ(a);
    b.add(g, pickR(rng, trunk), px, py, z);
    // A darker ring where the old fronds fell.
    const ring = new THREE.CylinderGeometry(r0 + 0.02, r0 + 0.02, 0.08, 7);
    ring.rotateZ(a);
    b.add(ring, '#544030', px, py + 0.02, z);
    px -= Math.sin(a) * sl;
    py += Math.cos(a) * sl;
  }
  const tx = px;
  const ty = py;
  // Coconuts and the frond bases.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    b.blob(0.17, tx + Math.cos(a) * 0.22, ty - 0.25, z + Math.sin(a) * 0.22, i % 2 ? '#6b5a2a' : '#7f6e30');
  }
  b.blob(0.32, tx, ty - 0.05, z, '#5f6a2e', 0.8);

  // Fronds: an arching spine in four pieces, darker at the base and bright at the tip.
  const n = 9;
  const base = pickR(rng, ['#2f6b2e', '#3a7432', '#356b30']);
  const tip = pickR(rng, ['#8cc05a', '#9ccf62', '#7fb84e']);
  b.sway = 1;
  for (let i = 0; i < n; i++) {
    const yaw = (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2);
    let fx = tx;
    let fy = ty + 0.05;
    let fz = z;
    let pitch = rng.range(0.15, 0.5) - (i % 3 === 0 ? 0.3 : 0);
    const pieces = 4;
    const flen = rng.range(2.6, 3.4) / pieces;
    for (let k = 0; k < pieces; k++) {
      const t = k / (pieces - 1);
      const wa = 0.55 - t * 0.14;
      const wb = k === pieces - 1 ? 0.04 : 0.55 - (t + 1 / pieces) * 0.14;
      const g = foldStrip(flen, wa, wb, 0.45);
      g.rotateX(pitch);
      g.rotateY(yaw);
      b.sway = 0.4 + t * 0.9;
      b.add(g, mix(base, tip, t), fx, fy, fz);
      // Walk to the end of this piece; the next droops more.
      const dirX = -Math.sin(yaw) * Math.cos(pitch);
      const dirZ = -Math.cos(yaw) * Math.cos(pitch);
      fx += dirX * flen;
      fz += dirZ * flen;
      fy += Math.sin(pitch) * flen;
      pitch -= 0.28;
    }
  }
  b.sway = 0;
}

/**
 * A broad shade tree (neem, mango, plane): a forked trunk and a layered crown, darker and denser
 * underneath and lighter on top where the sky reaches it. `bloom` scatters pale blossom that
 * catches the leaf glow.
 */
export function canopyTree(
  b: GeoBuilder, rng: Rng, leaf: readonly string[], trunkCol: string, x: number, z: number, side: number,
  scale = 1, bloom = 0,
): void {
  const s = scale;
  const th = 3.4 * s;
  b.add(new THREE.CylinderGeometry(0.2 * s, 0.34 * s, th, 7).translate(0, th / 2, 0), trunkCol, x, 0, z);
  // Root flare and two limbs.
  b.add(new THREE.CylinderGeometry(0.34 * s, 0.55 * s, 0.35 * s, 7).translate(0, 0.17 * s, 0), mix(trunkCol, '#2a2018', 0.25), x, 0, z);
  for (const k of [-1, 1]) {
    const limb = new THREE.CylinderGeometry(0.1 * s, 0.17 * s, 2.2 * s, 6).translate(0, 1.1 * s, 0);
    limb.rotateZ(k * 0.55);
    limb.rotateY(rng.range(-0.6, 0.6));
    b.add(limb, trunkCol, x, th * 0.82, z);
  }
  const dark = pickR(rng, leaf);
  const light = mix(dark, '#c8e07a', 0.38);
  const mid = mix(dark, light, 0.5);
  b.sway = 1;
  // Leaves on the crown (overlapping leaf detail where the surfaces are loaded).
  const was = b.surface;
  b.surface = Surf.Leaf;
  // Lower shell: wide and dark. Upper puffs: smaller and sky-lit.
  const cy = th + 1.4 * s;
  b.puff(2.5 * s, x, cy, z, mix(dark, '#10200e', 0.18), 0.55, x + z);
  const puffs = 6;
  for (let i = 0; i < puffs; i++) {
    const a = (i / puffs) * Math.PI * 2 + rng.range(-0.3, 0.3);
    const r = rng.range(1.2, 1.9) * s;
    b.puff(rng.range(1.0, 1.4) * s, x + Math.cos(a) * r - side * 0.3 * s, cy + rng.range(0.4, 1.0) * s, z + Math.sin(a) * r, i % 2 ? mid : dark, 0.7, i + x);
  }
  b.puff(1.3 * s, x, cy + 1.3 * s, z, light, 0.7, z);
  b.puff(0.9 * s, x + rng.range(-0.8, 0.8) * s, cy + 1.8 * s, z + rng.range(-0.8, 0.8) * s, mix(light, '#e8f0a0', 0.3), 0.75, x - z);
  if (bloom > 0) {
    const cols = ['#ffd9e6', '#fff0c8', '#ffc8a8', '#f4e8ff'];
    const c = pickR(rng, cols);
    const nB = Math.round(10 * bloom);
    for (let i = 0; i < nB; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(0.4, 2.0) * s;
      b.blob(0.16 * s, x + Math.cos(a) * r, cy + rng.range(1.0, 2.2) * s, z + Math.sin(a) * r, c, 0.8);
    }
  }
  b.surface = was;
  b.sway = 0;
}

/** A low flowering shrub (bougainvillea, hibiscus): leafy mound with bright flower clusters. */
/** With `glow` (night), the flowers are self-lit and shine softly in the dark. */
export function shrub(b: GeoBuilder, rng: Rng, x: number, z: number, s = 1, glow?: GeoBuilder): void {
  const leaf = pickR(rng, ['#2f6b34', '#3f7d3a', '#356f30']);
  const flower = pickR(rng, ['#e0408a', '#f06a3a', '#f2c23a', '#f4f0e8', '#c04ad0']);
  b.sway = 0.35;
  const was = b.surface;
  b.surface = Surf.Leaf;
  b.puff(0.7 * s, x, 0.4 * s, z, leaf, 0.7);
  b.puff(0.5 * s, x + 0.45 * s, 0.55 * s, z + 0.2 * s, mix(leaf, '#a8d070', 0.3), 0.8);
  b.puff(0.45 * s, x - 0.4 * s, 0.5 * s, z - 0.25 * s, leaf, 0.8);
  b.surface = was;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng.range(0, 0.6);
    (glow ?? b).blob(0.12 * s, x + Math.cos(a) * 0.5 * s, 0.75 * s + rng.range(0, 0.2) * s, z + Math.sin(a) * 0.45 * s, glow ? mix(flower, '#ffffff', 0.35) : flower);
  }
  b.sway = 0;
}

/**
 * Tufts of tall grass and wild flowers scattered over a strip of verge. Each tuft is three
 * crossed blades; the tips sway.
 */
export function verge(b: GeoBuilder, rng: Rng, x0: number, x1: number, z0: number, z1: number, count: number, dry = false, glow?: GeoBuilder): void {
  const greens = dry ? ['#9a8a4a', '#a8964e', '#7f7a40'] : ['#4f8a3a', '#5f9a40', '#3f7a34', '#6fa848'];
  const flowers = ['#f2c23a', '#f4f0e8', '#e0708a', '#b89af0', '#f08a3a'];
  for (let i = 0; i < count; i++) {
    const x = rng.range(Math.min(x0, x1), Math.max(x0, x1));
    const z = rng.range(Math.min(z0, z1), Math.max(z0, z1));
    const col = pickR(rng, greens);
    const h = rng.range(0.35, 0.7);
    b.sway = 0.5;
    for (let k = 0; k < 3; k++) {
      const g = foldStrip(h, 0.06, 0.01, 0.2);
      g.rotateX(Math.PI / 2 - rng.range(0.1, 0.45));
      g.rotateY((k / 3) * Math.PI * 2 + rng.range(0, 1));
      b.add(g, k === 0 ? col : mix(col, '#c8e07a', 0.25), x, 0, z);
    }
    if (rng.chance(0.35)) {
      // At night some wild flowers glow: pale cyan and peach points in the grass.
      if (glow && rng.chance(0.6)) glow.blob(0.08, x, h * 0.9, z, pickR(rng, ['#9ff4e4', '#ffe0b0', '#d8c8ff']));
      else {
        const [fx, col2] = [x + rng.range(-0.1, 0.1), pickR(rng, flowers)];
        b.add(petals(rng.range(0.055, 0.085)), col2, fx, h * 0.9, z, rng.range(-0.1, 0.5), rng.range(0, 6), rng.range(-0.3, 0.3));
        b.add(new THREE.ConeGeometry(0.022, 0.02, 5), col2 === '#f2c23a' ? '#8a5a1e' : '#f2c23a', fx, h * 0.9 + 0.022, z);
      }
    }
    b.sway = 0;
  }
}

/**
 * A sward of standing grass: single blades, dark at the root and pale at the tip, that bow to the
 * wind from the root up. Each is one triangle turned towards the oncoming traffic, lit from above like
 * the ground it stands on, so a field reads as one soft surface. They sink into the ground with
 * distance (a sway above 1 tells the street shader, see BLADE_SWAY) before the far view drops them.
 * `free` says whether a spot is clear of houses, wrecks and the like.
 */
export function sward(b: GeoBuilder, rng: Rng, x0: number, x1: number, z0: number, z1: number, count: number, ground: string, free: (x: number, z: number) => boolean): void {
  const pos: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  const sway: number[] = [];
  const [root, tip, c] = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  // In clumps: a few blades from one spot, with bare earth between.
  for (let left = count; left > 0;) {
    const cx = x0 + (x1 - x0) * rng.next() ** 1.35;
    const cz = rng.range(z0, z1);
    const n = rng.int(5, 11);
    left -= n;
    if (!free(cx, cz)) continue;
    const tall = rng.range(0.24, 0.5) * (rng.chance(0.15) ? 1.45 : 1);
    root.set(ground).multiplyScalar(0.62);
    tip.set(ground).lerp(c.set(rng.chance(0.25) ? '#f0e08a' : '#c4e07c'), rng.range(0.3, 0.6));
    for (let k = 0; k < n; k++) {
      const [x, z] = [cx + rng.range(-0.24, 0.24), cz + rng.range(-0.24, 0.24)];
      const yaw = rng.range(-0.9, 0.9);
      const [h, w] = [tall * rng.range(0.6, 1.1), rng.range(0.022, 0.042)];
      const [dx, dz] = [Math.cos(yaw) * w, -Math.sin(yaw) * w];
      const lean = rng.range(-0.35, 0.35) * h;
      pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lean, h, z + rng.range(-0.2, 0.2) * h);
      col.push(root.r, root.g, root.b, root.r, root.g, root.b, tip.r, tip.g, tip.b);
      nor.push(0, 1, 0, 0, 1, 0, Math.sin(yaw) * 0.35, 1, Math.cos(yaw) * 0.35);
      sway.push(0, 0, BLADE_SWAY);
    }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  const was = b.surface;
  b.surface = Surf.Blade;
  b.closeOnly = true;
  b.addPainted(g);
  b.closeOnly = false;
  b.surface = was;
}

/** The sway of a grass blade's tip (over 1.4 to the street shader). Leaves and fronds stay under that; wires are 2. */
export const BLADE_SWAY = 1.5;

/** A wild flower's head: five petals round a point, cupped a little, seen from above and from behind. */
function petals(r: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const at = (i: number): [number, number, number] => {
    const a = (i / 10) * Math.PI * 2;
    const k = i % 2 ? r * 0.34 : r;
    return [Math.cos(a) * k, i % 2 ? 0.004 : r * 0.34, Math.sin(a) * k];
  };
  for (let i = 0; i < 10; i++) {
    const [p, q] = [at(i), at((i + 1) % 10)];
    pos.push(0, 0, 0, ...q, ...p, 0, -0.004, 0, ...p, ...q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Hill pine colours: deep blue-green forest, and the bright lime of young pines in the sun. */
export const PINE_DEEP = ['#2c4f50', '#2a4a52', '#31574f', '#27454c'] as const;
export const PINE_LIME = ['#7aa83e', '#86b343', '#6f9c3a'] as const;

/**
 * A stylised hill pine: a red-brown trunk under three or four stacked cones, each tier smaller
 * and paler toward the sunlit tip. Flat faces catch the light in facets. About 60 triangles,
 * far fewer than a leafy crown, so forests of them stay cheap. `y` is the ground under it.
 */
export function conePine(b: GeoBuilder, rng: Rng, x: number, y: number, z: number, s = 1, palette: readonly string[] = PINE_DEEP): void {
  const was = b.surface;
  b.surface = Surf.Wood;
  const spin = rng.range(0, Math.PI);
  // Turned with the tiers, so two trunks side by side never share a face plane.
  b.add(new THREE.CylinderGeometry(0.07 * s, 0.13 * s, 1.1 * s, 5).translate(0, 0.55 * s, 0), '#7a4232', x, y, z, 0, spin, 0);
  b.surface = Surf.Leaf;
  b.sway = 0.5;
  const base = pickR(rng, palette);
  const tip = mix(base, palette === PINE_LIME ? '#d8ec7a' : '#9fc070', 0.42);
  // Low graphics (coarse leaves): fewer, plainer tiers.
  const low = !GeoBuilder.leafFine;
  const tiers = low ? 2 : s > 1.15 ? 4 : 3;
  let ty = 0.6 * s;
  for (let i = 0; i < tiers; i++) {
    const k = tiers > 1 ? i / (tiers - 1) : 0;
    const r = (1.05 - k * 0.55) * s;
    const h = (1.45 - k * 0.35) * s;
    const g = new THREE.ConeGeometry(r, h, low ? 5 : 7, 1).toNonIndexed();
    g.computeVertexNormals();
    g.rotateY(spin + i * 0.45);
    g.translate(0, h / 2, 0);
    b.add(g, mix(base, tip, k * 0.85), x, y + ty, z);
    ty += h * 0.52;
  }
  b.sway = 0;
  b.surface = was;
}
