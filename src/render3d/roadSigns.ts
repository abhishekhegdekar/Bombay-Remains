import * as THREE from 'three';
import { GeoBuilder } from './geo';

/** Boards that stand on the road, lettered in flat strokes so they need no texture of their own. */

/** The letters of the boards as strokes, each from (x, y) to (x, y) in a box 1 wide and 1 tall. */
const STROKES: Record<string, number[][]> = {
  R: [[0, 0, 0, 1], [0, 1, 0.8, 1], [0.8, 1, 0.8, 0.5], [0.8, 0.5, 0, 0.5], [0.35, 0.5, 0.85, 0]],
  O: [[0, 0, 0, 1], [0, 1, 0.85, 1], [0.85, 1, 0.85, 0], [0.85, 0, 0, 0]],
  A: [[0, 0, 0.42, 1], [0.42, 1, 0.85, 0], [0.18, 0.36, 0.67, 0.36]],
  D: [[0, 0, 0, 1], [0, 1, 0.55, 1], [0.55, 1, 0.85, 0.7], [0.85, 0.7, 0.85, 0.3], [0.85, 0.3, 0.55, 0], [0.55, 0, 0, 0]],
  W: [[0, 1, 0.22, 0], [0.22, 0, 0.45, 0.7], [0.45, 0.7, 0.68, 0], [0.68, 0, 0.9, 1]],
  K: [[0, 0, 0, 1], [0.8, 1, 0, 0.42], [0.25, 0.6, 0.85, 0]],
  I: [[0.4, 0, 0.4, 1]],
  N: [[0, 0, 0, 1], [0, 1, 0.8, 0], [0.8, 0, 0.8, 1]],
  P: [[0, 0, 0, 1], [0, 1, 0.8, 1], [0.8, 1, 0.8, 0.45], [0.8, 0.45, 0, 0.45]],
  G: [[0.85, 1, 0, 1], [0, 1, 0, 0], [0, 0, 0.85, 0], [0.85, 0, 0.85, 0.48], [0.85, 0.48, 0.45, 0.48]],
  L: [[0, 0, 0, 1], [0, 0, 0.8, 0]],
  C: [[0.85, 1, 0, 1], [0, 1, 0, 0], [0, 0, 0.85, 0]],
  E: [[0, 0, 0, 1], [0, 1, 0.8, 1], [0, 0.52, 0.65, 0.52], [0, 0, 0.8, 0]],
  S: [[0.85, 1, 0, 1], [0, 1, 0, 0.52], [0, 0.52, 0.85, 0.52], [0.85, 0.52, 0.85, 0], [0.85, 0, 0, 0]],
  T: [[0, 1, 0.9, 1], [0.45, 1, 0.45, 0]],
  H: [[0, 0, 0, 1], [0.85, 0, 0.85, 1], [0, 0.5, 0.85, 0.5]],
  Y: [[0, 1, 0.43, 0.48], [0.86, 1, 0.43, 0.48], [0.43, 0.48, 0.43, 0]],
};

/** A line of words in flat strokes, centred on x, facing the driver. */
export function words(b: GeoBuilder, text: string, x: number, y: number, z: number, size: number, thick: number, colour: string): void {
  const [w, gap] = [size * 0.62, size * 0.22];
  const step = w + gap;
  let at = x - (text.length * step - gap) / 2;
  for (const ch of text) {
    for (const [x0, y0, x1, y1] of STROKES[ch] ?? []) {
      const dx = (x1! - x0!) * w;
      const dy = (y1! - y0!) * size;
      b.add(new THREE.PlaneGeometry(Math.hypot(dx, dy) + thick, thick), colour, at + ((x0! + x1!) / 2) * w, y + ((y0! + y1!) / 2) * size, z, 0, 0, Math.atan2(dy, dx));
    }
    at += step;
  }
}

/** The road men's board on its trestle: yellow with a black border, a striped rail under it, an amber lamp on top. */
export function roadWorks(foot: number, x = 0): GeoBuilder {
  const b = new GeoBuilder();
  const [w, y0, y1] = [1.3, 0.56, 1.24];
  const mid = (y0 + y1) / 2;
  b.box(w + 0.05, y1 - y0 + 0.05, 0.025, x, mid, foot - 0.012, '#1c1c1e');
  b.box(w, y1 - y0, 0.025, x, mid, foot, '#f2b81e');
  words(b, 'ROAD WORK', x, 0.96, foot + 0.0145, 0.165, 0.034, '#17171a');
  words(b, 'IN PROGRESS', x, 0.67, foot + 0.0145, 0.13, 0.027, '#17171a');
  // The rail below, striped red and white, and the legs, splayed fore and aft.
  for (let i = 0; i < 6; i++) b.box(w / 6, 0.15, 0.03, x - w / 2 + (i + 0.5) * (w / 6), 0.37, foot, i % 2 ? '#efe9da' : '#d2331f');
  for (const e of [-1, 1]) for (const f of [-1, 1]) b.box(0.04, 1.24, 0.04, x + e * (w / 2 + (f > 0 ? 0.05 : 0)), 0.6, foot - 0.03 + f * 0.13, '#3a3c40', -f * 0.2);
  b.cylinder(0.055, 0.11, x + w / 2 - 0.12, y1 + 0.075, foot, '#ffb020', 8);
  return b;
}
