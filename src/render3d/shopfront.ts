import * as THREE from 'three';
import type { Rng } from '../core/rng';
import type { GeoBuilder } from './geo';

/** What each kind of shop keeps on its shelves. */
const GOODS = [
  ['#8c2f1c', '#96611a', '#33573a', '#8f7c56', '#294a66'],
  ['#7d2440', '#944822', '#947322', '#3d3d72', '#1d5650'],
  ['#8f7f5e', '#735a34', '#5e4426', '#95886a', '#523a20'],
] as const;

/**
 * An open shop seen from the street: a warm back wall under one tube light, shelves of stock, a
 * counter with jars, sometimes the keeper behind it, all inside a frame. Everything lies within a hand
 * of the building's face, painted light on dark, so the opening reads as a lit room and not as a
 * white panel. `face` is the wall's x, `side` which side of the street it stands on.
 */
export function shopfront(b: GeoBuilder, glow: GeoBuilder, rng: Rng, face: number, side: number, cz: number, w: number, warm: string, top = 2.3): void {
  const x = (out: number): number => face - side * out;
  const low = 0.1;
  const h = top - low;
  const wall = warm === '#fff3d6' ? '#5e5a44' : warm === '#ffd0a0' ? '#6b4024' : '#684d27';
  glow.box(0.06, h, w, x(0.02), low + h / 2, cz, wall);
  glow.box(0.03, 0.34, w, x(0.05), top - 0.18, cz, '#a87a40');
  glow.box(0.05, 0.05, Math.min(1.4, w * 0.5), x(0.08), top - 0.2, cz, '#fff4d8');
  // Shelves and what stands on them, in runs of a few things of one kind.
  const goods = GOODS[rng.int(0, GOODS.length)]!;
  for (const y of [1.12, 1.62]) {
    b.box(0.05, 0.035, w - 0.1, x(0.075), y, cz, '#2e2118');
    let z = cz - w / 2 + 0.12;
    while (z < cz + w / 2 - 0.2) {
      const run = Math.min(rng.range(0.25, 0.75), cz + w / 2 - 0.1 - z);
      const tall = rng.range(0.16, 0.36);
      // Tins, jars or packets of one kind side by side, no two standing quite alike.
      const each = rng.range(0.09, 0.17);
      const n = rng.chance(0.86) ? Math.max(1, Math.floor((run - 0.03) / each)) : 0;
      const colour = new THREE.Color(goods[rng.int(0, goods.length)]!);
      for (let i = 0; i < n; i++) {
        const h2 = tall * (0.88 + ((i * 7) % 5) * 0.03);
        const item = new THREE.PlaneGeometry(each - 0.022, h2).rotateY((-side * Math.PI) / 2);
        glow.add(item, colour.clone().multiplyScalar(0.82 + ((i * 3) % 4) * 0.09), x(0.09), y + 0.02 + h2 / 2, z + (i + 0.5) * each);
      }
      z += run;
    }
  }
  // The counter along the front, half the width, jars on it; the keeper behind.
  const cw = w * rng.range(0.45, 0.62);
  const cs = rng.chance(0.5) ? -1 : 1;
  const at = cz + cs * (w - cw) * 0.5;
  if (rng.chance(0.6)) {
    const kz = at + rng.range(-0.3, 0.3) * cw;
    b.box(0.02, 0.62, 0.42, x(0.1), 1.1, kz, '#241a18');
    b.box(0.02, 0.24, 0.2, x(0.1), 1.54, kz, '#241a18');
  }
  b.box(0.07, 0.8, cw, x(0.125), low + 0.4, at, '#4a3222');
  b.box(0.085, 0.05, cw + 0.06, x(0.1375), low + 0.82, at, '#7a5a3a');
  for (let i = 0; i < 3; i++) glow.box(0.04, 0.17, 0.12, x(0.15), low + 0.93, at + (i - 1) * 0.2, goods[i]!);
  // Frame and posts.
  const posts = Math.max(1, Math.round(w / 2.2));
  for (let i = 0; i <= posts; i++) b.box(0.12, h, 0.09, x(0.13), low + h / 2, cz - w / 2 + (i / posts) * w, '#2b2a2c');
  b.box(0.12, 0.1, w + 0.09, x(0.13), top - 0.02, cz, '#2b2a2c');
}

const ROOM = { warm: ['#8a6a3c', '#c79a58'], cool: ['#4c6070', '#8199a8'] } as const;
const CURTAIN = ['#5c2a20', '#2c4552', '#54461f', '#3a2c48', '#3c4a2c'];

/**
 * A lit window seen from outside at night: a dim room, brighter up by its light, curtains pulled
 * part way, a frame with bars, and now and then someone standing at it. `out` is the way the wall
 * faces, as (x, z); the window's middle is at (x, y, z), on the wall.
 */
export function roomWindow(b: GeoBuilder, glow: GeoBuilder, out: readonly [number, number], x: number, y: number, z: number, w: number, h: number, seed: number, cool = false, bright = 1): void {
  const ry = Math.atan2(out[0], out[1]);
  const put = (to: GeoBuilder, pw: number, ph: number, along: number, up: number, off: number, colour: string, deep = 0.02): void =>
    to.box(pw, ph, deep, x + out[0] * off + out[1] * along, y + up, z + out[1] * off - out[0] * along, colour, 0, ry, 0);
  const dimmed = (hex: string): string => (bright === 1 ? hex : `#${new THREE.Color(hex).multiplyScalar(bright).getHexString()}`);
  const [low, high] = ROOM[cool ? 'cool' : 'warm'];
  put(glow, w, h, 0, 0, 0.02, dimmed(low));
  put(glow, w, h * 0.3, 0, h * 0.35, 0.03, dimmed(high));
  const cloth = dimmed(CURTAIN[seed % CURTAIN.length]!);
  if (seed % 4 !== 1) put(glow, w * 0.22, h, -w * 0.39, 0, 0.045, cloth);
  if (seed % 4 !== 2) put(glow, w * (seed % 3 ? 0.18 : 0.34), h, w * (seed % 3 ? 0.41 : 0.33), 0, 0.045, cloth);
  if (seed % 5 === 0) {
    put(b, w * 0.18, h * 0.5, -w * 0.06, -h * 0.25, 0.045, '#15110e');
    put(b, w * 0.08, h * 0.17, -w * 0.06, h * 0.09, 0.045, '#15110e');
  }
  put(b, 0.05, h, 0, 0, 0.07, '#2c251e', 0.04);
  put(b, w, 0.05, 0, h * 0.18, 0.07, '#2c251e', 0.04);
  for (const s of [-1, 1]) {
    put(b, w + 0.12, 0.07, 0, (s * h) / 2, 0.07, '#4a4034', 0.08);
    put(b, 0.07, h, (s * w) / 2, 0, 0.07, '#4a4034', 0.08);
  }
}
