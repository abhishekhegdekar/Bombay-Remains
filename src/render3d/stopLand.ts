import * as THREE from 'three';
import type { Rng } from '../core/rng';
import type { Region } from './checkpoints';
import { shrub, sward } from './flora';
import { blend } from './fronts';
import { GeoBuilder } from './geo';
import { plots } from './roadside';
import { Surf } from './surfaces';

/**
 * The land round a story stop: the worn stretch of road behind the people, the dust and gravel along
 * it, grass that grows in cushions, and the fields that run back to the hills. The stop itself
 * (its house, its wrecks, what lies about) is built elsewhere and stands on this.
 */

type Free = (x: number, z: number) => boolean;

/** A band of gravel along x whose edges wander, laid over the ground at `y`; it runs `half` metres each way. */
export function gravel(b: GeoBuilder, rng: Rng, z0: number, z1: number, y: number, ground: string, half = 34): void {
  const step = 1.6;
  const [pos, col]: [number[], number[]] = [[], []];
  const [pale, c] = [new THREE.Color(ground).lerp(new THREE.Color('#a39a86'), 0.5), new THREE.Color()];
  const row = (): [number, number, number] => [z0 + rng.range(-0.28, 0.28), z1 + rng.range(-0.28, 0.28), rng.range(0.86, 1.06)];
  let was = row();
  for (let x = -half; x < half; x += step) {
    const now = row();
    const [a, d, e, f] = [[x, was[0]], [x, was[1]], [x + step, now[0]], [x + step, now[1]]] as const;
    for (const [p, k] of [[a, was[2]], [d, was[2]], [f, now[2]], [a, was[2]], [f, now[2]], [e, now[2]]] as const) {
      pos.push(p[0], y, p[1]);
      c.copy(pale).multiplyScalar(k).toArray(col, col.length);
    }
    was = now;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  b.surface = Surf.Sand;
  b.addPainted(g);
}

/** The road behind the group, z from -8 to -1.6: mended asphalt, faded lines, a kerb of single stones and dust on both sides. */
export function stopRoad(b: GeoBuilder, rng: Rng, ground: string, dust: boolean): void {
  const was = b.surface;
  b.surface = Surf.Asphalt;
  b.box(200, 0.03, 6.4, 0, 0, -4.8, '#34353a');
  // Mended places, and the paler lanes that tyres have polished.
  for (let i = 0; i < 9; i++) b.box(rng.range(1.2, 4), 0.004, rng.range(0.7, 1.7), -30 + i * 7 + rng.range(-2, 2), 0.0172 + i * 0.0003, rng.chance(0.5) ? -6.4 : -3.1, rng.chance(0.6) ? '#2a2b2f' : '#3d3e42', 0, rng.range(-0.05, 0.05), 0);
  b.surface = Surf.Generic;
  // The middle line and the two at the edges, with the paint gone in places.
  for (let x = -96; x < 96; x += 6) b.box(3, 0.035, 0.15, x, 0.01, -4.8, blend('#cfcac0', '#4a4b4e', Math.abs(x) < 40 ? rng.range(0, 0.45) : 0));
  for (const z of [-7.72, -1.98]) for (let x = -33; x < 33; x += 3) if (!rng.chance(0.16)) b.box(rng.range(2.2, 2.98), 0.012, 0.11, x + 1.5, 0.014, z, blend('#c9c4b8', '#4a4b4e', rng.range(0.1, 0.55)));
  // The kerb is behind their heels: the two rows of people stand between z = 0.3 and -1.3.
  b.surface = Surf.Concrete;
  for (const s of [-1, 1]) b.box(68, 0.12, 0.4, s * 67, 0.06, -1.5, '#8a8478');
  for (let i = 0; i < 66; i++) {
    const sunk = rng.chance(0.12) ? 0.035 : 0;
    b.box(0.975, 0.12, 0.4, -32.5 + i, 0.06 - sunk, -1.5 + rng.range(-0.015, 0.015), blend(i % 2 ? '#b9b3a4' : '#57544e', '#847c6c', rng.range(0.35, 0.85)));
  }
  if (dust) {
    gravel(b, rng, -1.32, 0.35, 0.004, ground);
    gravel(b, rng, -9.3, -7.9, 0.004, ground);
    // Loose stones along the edge of it.
    b.surface = Surf.Rock;
    for (let i = 0; i < 26; i++) b.box(rng.range(0.05, 0.13), 0.05, rng.range(0.05, 0.1), rng.range(-16, 16), 0.02, rng.chance(0.6) ? rng.range(-1.2, 0.5) : rng.range(-9.3, -8.1), blend('#8a8272', '#5e584c', rng.next()), 0, rng.range(0, 3), rng.range(-0.3, 0.3));
  }
  b.surface = was;
}

/** Grass in cushions over the open ground in front, thick on green land and thin on dry, never where `free` says somebody or something is. */
export function cushions(b: GeoBuilder, rng: Rng, ground: string, free: Free): void {
  const c = new THREE.Color(ground);
  const green = c.g > c.r * 1.08;
  const [n, blades] = [green ? 34 : 17, GeoBuilder.leafFine ? 58 : 26];
  const col = `#${c.lerp(new THREE.Color(green ? '#5f8a3a' : '#8a8a4a'), 0.55).getHexString()}`;
  for (let i = 0; i < n; i++) {
    const [x, z, r] = [rng.range(-13, 15), rng.range(0.7, 11), rng.range(0.35, 0.95)];
    // Thinner where people stand, so nobody is up to the knees in it.
    const near = x > -2.4 && x < 5.6 && z < 5;
    sward(b, rng, x - r, x + r, z - r * 0.7, z + r * 0.7, blades * r * (near ? 0.65 : 1), col, (px, pz) => Math.hypot((px - x) / r, (pz - z) / (r * 0.7)) < 1 && free(px, pz));
  }
}

/** Fields behind the stop, from z = -23 back to the haze: plots behind their banks, with bushes on them. */
export function stopFields(b: GeoBuilder, rng: Rng, region: Region, tree: (x: number, z: number, s: number) => void): void {
  const [len, dry] = [26, region === 'deccan'];
  for (const [band, edge] of [14, 32].entries()) {
    for (let k = -2; k < 2; k++) {
      const part = new GeoBuilder();
      plots(part, rng, 1, edge, len, dry);
      const g = part.build();
      // Built along the road's length; turned to lie across the back.
      b.addBuilt(g, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(k * len + len + band * 7, 0, 0));
      g.dispose();
    }
  }
  const was = b.surface;
  for (let i = 0; i < 9; i++) shrub(b, rng, rng.range(-34, 34), -22.6 - (i % 3) * 8 + rng.range(-0.4, 0.4), rng.range(0.7, 1.2));
  b.surface = was;
  for (const x of [-31, -13, 9, 29]) tree(x + rng.range(-3, 3), -31 - rng.range(0, 9), rng.range(1, 1.4));
}
