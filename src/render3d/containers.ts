import * as THREE from 'three';
import type { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/** Shipping containers, on the ship, on the quay and in the harbour yard. */

export const CONTAINER = ['#b5361d', '#2e6fb7', '#2f8a6a', '#d8a530', '#8a8f96', '#6a3f8a', '#c86a2a'];

/** One container's pressed-steel skin, folded once and shared: ribbed sides and end, flat roof. */
let ribs: { side: THREE.BufferGeometry; end: THREE.BufferGeometry } | null = null;
function pressed(len: number, h: number, folds: number): THREE.BufferGeometry {
  // Trapezoid ribs, as they are rolled: out, along, in, along.
  const n = folds * 4;
  const g = new THREE.PlaneGeometry(len, h, n, 1);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, (i % (n + 1)) % 4 < 2 ? 0 : -0.07);
  g.computeVertexNormals();
  return g;
}

/** A shipping container: corner posts and rails round ribbed steel, lock rods on its door end. */
export function container(b: GeoBuilder, x: number, y: number, z: number, col: string): void {
  ribs ??= { side: pressed(5.7, 2.36, 11), end: pressed(2.16, 2.36, 4) };
  const was = b.surface;
  b.surface = Surf.None;
  const dark = new THREE.Color(col).multiplyScalar(0.78).getStyle();
  for (const s of [-1, 1]) {
    b.add(ribs.side.clone(), col, x + s * 1.18, y + 1.3, z, 0, (s * Math.PI) / 2, 0);
    b.add(ribs.end.clone(), col, x, y + 1.3, z + s * 2.97, 0, s > 0 ? 0 : Math.PI, 0);
    for (const e of [-1, 1]) b.box(0.13, 2.6, 0.13, x + s * 1.14, y + 1.3, z + e * 2.94, dark);
    for (const ey of [0.07, 2.53]) b.box(0.12, 0.13, 5.9, x + s * 1.15, y + ey, z, dark);
  }
  b.box(2.2, 0.05, 5.86, x, y + 2.55, z, col);
  for (const dx of [-0.72, -0.3, 0.3, 0.72]) b.box(0.04, 2.3, 0.04, x + dx, y + 1.3, z + 3.02, '#b8b4aa');
  b.surface = was;
}
