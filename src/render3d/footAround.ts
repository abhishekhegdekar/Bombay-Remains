import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { FootLevel } from '../systems/foot';
import { regionTree, type Region } from './checkpoints';
import { shrub, sward, verge } from './flora';
import { GeoBuilder } from './geo';
import { buildRound, type Round } from './horizon';
import { Surf } from './surfaces';

/**
 * What lies round a place in the open that is searched on foot: trees and scrub just past its edges,
 * and past the fog the hills, the towns and the sea's edge, all the way round. Without it the ground
 * ran out flat into an empty sky whichever way Raj looked.
 */

const BACK = -Math.PI / 2;
const FRONT = Math.PI / 2;

function regionOf(l: FootLevel): Region {
  if (l.layout === 'temple' || l.layout === 'falls') return 'ghat';
  if (l.layout === 'shore' && l.shore !== 'river' || l.look === 'villa') return 'coast';
  return 'deccan';
}

function roundOf(l: FootLevel): Round {
  switch (l.layout) {
    // The shore runs along the back: sea there, headlands closing in at its ends, the village behind.
    case 'shore':
      if (l.shore === 'river') return { towns: [BACK + 0.5, FRONT], town: 'village' };
      return { sea: [BACK - 1.35, BACK + 1.35], towns: l.shore === 'lighthouse' ? [FRONT + 0.7] : [FRONT - 0.6, FRONT + 0.9], town: 'village' };
    case 'temple': return { towns: [], town: 'village' };
    case 'falls': return { towns: [], town: 'village' };
    case 'roadblock': return { towns: [BACK, FRONT + 0.4], town: 'city' };
    default: return { towns: [BACK + 0.2, FRONT - 0.7, Math.PI], town: 'village' };
  }
}

/** Beyond the fog: one unlit mesh in the air's own colours, with the light of the hour baked in. */
export function farRound(l: FootLevel, sky: THREE.Color): THREE.Mesh {
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  const dark = !l.time;
  buildRound(b, glow, regionOf(l), sky, 118, dark, roundOf(l));
  const geo = b.build();
  const n = geo.getAttribute('normal');
  const c = geo.getAttribute('color');
  for (let i = 0; i < c.count; i++) {
    const k = 0.9 + Math.max(0, n.getY(i)) * 0.14 + n.getX(i) * -0.07 + n.getZ(i) * 0.03;
    c.setXYZ(i, Math.min(1, c.getX(i) * k), Math.min(1, c.getY(i) * k), Math.min(1, c.getZ(i) * k));
  }
  const all = new GeoBuilder();
  const still = new THREE.Matrix4();
  all.addBuilt(geo, still);
  geo.dispose();
  const lit = glow.build();
  if (lit.getAttribute('position')) all.addBuilt(lit, still);
  lit.dispose();
  const m = new THREE.Mesh(all.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  m.position.z = -l.depth / 2;
  m.renderOrder = -5;
  m.userData.backdrop = m.userData.noCast = true;
  return m;
}

/** Trees and scrub past the edges of the ground: thick at the sides, none where the road or the water runs. */
export function edgeGreen(b: GeoBuilder, l: FootLevel, seed: number): void {
  const rng = new Rng(seed * 13 + l.width);
  const [W, D] = [l.width, l.depth];
  const region = regionOf(l);
  const sea = l.layout === 'shore';
  const cliff = l.layout === 'falls';
  const trees = GeoBuilder.leafFine ? 20 : 8;
  const was = b.surface;
  b.surface = Surf.Generic;
  // [along the edge, how far out] to a place: the two sides, the back, and across the road in front.
  const place = (i: number): [number, number] | null => {
    const out = 3.4 + rng.next() ** 1.5 * 17;
    const side = i % 5;
    if (side < 2) {
      // (The temple's left side drops into the valley, the falls' right side too.)
      const s = side ? 1 : -1;
      if ((l.layout === 'temple' && s < 0) || (cliff && s > 0)) return null;
      return [s * (W / 2 + out), -rng.range(1, sea ? D - 9 : D + 2)];
    }
    if (side < 4) return sea || cliff || l.layout === 'roadblock' ? null : [rng.range(-W / 2 - 8, W / 2 + 8), -D - out];
    return l.layout === 'roadblock' ? null : [rng.range(-W / 2 - 14, W / 2 + 14), 8 + out * 0.9];
  };
  for (let i = 0; i < trees; i++) {
    const p = place(i);
    if (p) regionTree(b, rng, region, p[0], p[1], rng.range(0.85, 1.2));
  }
  for (let i = 0; i < trees * 1.4; i++) {
    const p = place(i * 3 + 1);
    if (p) shrub(b, rng, p[0] * 0.98, p[1], rng.range(0.7, 1.2));
  }
  // Rough grass along the foot of the edges, so the ground outside starts with something.
  if (GeoBuilder.leafFine) {
    for (const s of [-1, 1]) {
      if (l.layout === 'temple' && s < 0) continue;
      for (let y = 1; y < (sea ? D - 10 : D); y += 5) {
        const x = s * (W / 2 + 1.7);
        verge(b, rng, x - 1.1, x + 1.1, -y - 4.5, -y, 7, region === 'deccan');
      }
    }
  }
  b.surface = was;
}

/** How a place in the open is grassed: over its own ground (blades, colour), and past which of its edges (blades a side, colour). */
interface Grassed {
  inside?: [number, string];
  left?: boolean;
  right?: boolean;
  back?: boolean;
  out: [number, string];
}

function grassOf(l: FootLevel): Grassed | null {
  switch (l.layout) {
    case 'falls': return { inside: [9000, '#6f8a48'], left: true, right: false, out: [1500, '#66803f'] };
    case 'shore':
      if (l.shore === 'lighthouse') return { inside: [6000, '#7c8450'], left: true, right: true, out: [700, '#6f7a48'] };
      return l.shore === 'river' ? { inside: [2200, '#7e7a44'], left: true, right: true, out: [1500, '#6c7a42'] } : null;
    case 'roadblock': return { left: true, right: true, out: [1700, '#66763e'] };
    case 'temple': return { left: false, right: true, back: true, out: [900, '#6c7f44'] };
    case 'house': return { left: true, right: true, back: true, out: [800, '#66763e'] };
    case 'gates':
    case 'camp': return { left: true, right: true, out: [700, '#7c7a48'] };
    default: return null;
  }
}

/**
 * Long grass that stands and moves with the wind: over the ground where it is a meadow, thickest along
 * its edges so the middle stays easy to read, and past the edges elsewhere. A fifth of it on Low.
 */
export function tallGrass(b: GeoBuilder, l: FootLevel, free: (x: number, y: number) => boolean): void {
  const of = grassOf(l);
  if (!of) return;
  const [W, D] = [l.width, l.depth];
  const rng = new Rng(W * 11 + D);
  const share = GeoBuilder.leafFine ? 1 : 0.2;
  // The water runs along the back of the falls and the shore.
  const back = l.layout === 'falls' || l.layout === 'shore' ? D - 7 : D;
  if (of.inside) {
    const [n, ground] = of.inside;
    for (const s of [-1, 1]) sward(b, rng, s * (W / 2 - 0.2), s * 0.6, -back, -0.8, (n / 2) * share, ground, (x, z) => free(x + W / 2, -z));
  }
  const [n, ground] = of.out;
  const all = (): boolean => true;
  if (of.left) sward(b, rng, -W / 2 - 0.4, -W / 2 - 8, -back, 0, n * share, ground, all);
  if (of.right) sward(b, rng, W / 2 + 0.4, W / 2 + 8, -back, 0, n * share, ground, all);
  if (of.back) sward(b, rng, -W / 2 - 6, W / 2 + 6, -D - 6, -D - 0.5, n * share, ground, all);
}
