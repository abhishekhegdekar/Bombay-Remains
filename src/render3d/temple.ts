import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

const STONE = '#6e675c';
const LIME = '#e6dcc4';
const TRIM = '#d8742a';
const GOLD = '#d6a63a';

/**
 * A roadside hill temple of the Sahyadris: a black stone plinth with steps, a lime-washed sanctum
 * with a pillared porch, the curved spire in ribbed tiers under its ribbed disc and brass pot, a
 * saffron flag, a bell in the porch, marigolds over the door and a lamp tower beside the steps.
 * Built round the origin with its door facing +z; `s` scales it.
 */
export function hillTemple(b: GeoBuilder, glow: GeoBuilder, x: number, z: number, ry = 0, s = 1, y = 0): void {
  const t = new GeoBuilder();
  const g = new GeoBuilder();
  // The plinth: three courses of black stone, each stepped in, and steps up to the porch.
  t.surface = Surf.Rock;
  for (const [i, w] of [5, 4.7, 4.4].entries()) t.box(w, 0.24, w + 0.5, 0, 0.12 + i * 0.24, 0.25, i % 2 ? '#7a7266' : STONE);
  for (let i = 0; i < 3; i++) t.box(1.7, 0.24 * (3 - i), 0.34, 0, 0.12 * (3 - i), 2.92 + i * 0.34, i % 2 ? '#7a7266' : STONE);
  const base = 0.72;
  // The sanctum, with corner pilasters, a moulding at the foot and a cornice.
  t.surface = Surf.Generic;
  t.box(2.7, 2.3, 2.6, 0, base + 1.15, -0.85, LIME);
  t.box(2.72, 0.34, 2.62, 0, base + 0.3, -0.85, '#d3c8ac');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) t.box(0.26, 2.3, 0.26, sx * 1.3, base + 1.15, -0.85 + sz * 1.25, '#efe7d2');
  t.box(2.95, 0.16, 2.85, 0, base + 0.08, -0.85, TRIM);
  t.box(3.1, 0.16, 3.0, 0, base + 2.36, -0.85, '#efe7d2');
  t.box(3.2, 0.09, 3.1, 0, base + 2.48, -0.85, TRIM);
  // Niches on the side walls.
  for (const sx of [-1, 1]) {
    t.box(0.06, 0.95, 0.62, sx * 1.36, base + 1.25, -0.85, TRIM);
    t.box(0.05, 0.75, 0.44, sx * 1.385, base + 1.22, -0.85, '#5a3a26');
  }
  // The spire: tiers that draw in along a curve, each a square with a second one turned inside it
  // for the ribs, then the ribbed disc, the brass pot and the flag.
  const tiers = 8;
  let ty = base + 2.52;
  for (let i = 0; i < tiers; i++) {
    const u = i / tiers;
    const w = 2.55 * Math.cos(u * 1.18);
    const h = 0.42 - u * 0.08;
    t.box(w * 0.82, h, w, 0, ty + h / 2, -0.85, i % 2 ? '#e2d6ba' : LIME);
    t.box(w, h, w * 0.82, 0, ty + h / 2, -0.85, i % 2 ? '#e2d6ba' : LIME);
    t.box(w * 0.36, h, w * 1.07, 0, ty + h / 2, -0.85, '#efe7d2');
    t.box(w * 1.07, h, w * 0.36, 0, ty + h / 2, -0.85, '#efe7d2');
    t.box(w * 1.04, 0.05, w * 1.04, 0, ty + h - 0.01, -0.85, i % 2 ? '#c9682a' : TRIM);
    ty += h;
  }
  t.cylinder(0.34, 0.16, 0, ty + 0.08, -0.85, LIME, 14);
  t.add(new THREE.TorusGeometry(0.4, 0.16, 8, 20).rotateX(Math.PI / 2), TRIM, 0, ty + 0.26, -0.85);
  t.lathe([[0.02, 0], [0.16, 0.03], [0.2, 0.16], [0.1, 0.28], [0.13, 0.33], [0.05, 0.42], [0.005, 0.56]], 0, ty + 0.4, -0.85, GOLD, 1, 14);
  t.box(0.035, 1.5, 0.035, 0.3, ty + 0.75, -0.95, '#5a4632');
  // A swallow-tailed saffron flag, flown out and drooping a little.
  t.sway = 0.4;
  const flag = new THREE.BufferGeometry();
  const f = [[0, 0.46], [0, 0], [0.42, 0.06], [0, 0.46], [0.42, 0.06], [0.44, 0.38], [0.44, 0.38], [0.42, 0.06], [0.62, 0.02], [0.44, 0.38], [0.5, 0.2], [0.86, 0.3]];
  flag.setAttribute('position', new THREE.Float32BufferAttribute([...f, ...[...f].reverse()].flatMap(([u, v], i) => [u!, v!, i < f.length ? 0.004 : -0.004]), 3));
  flag.computeVertexNormals();
  t.add(flag, '#e8641e', 0.32, ty + 1.02, -0.95);
  t.sway = 0;
  // The porch: four turned pillars, a beam, a low stepped roof.
  for (const sx of [-1, 1]) for (const pz of [0.75, 2.25]) {
    t.box(0.34, 0.2, 0.34, sx * 1.15, base + 0.1, pz, STONE);
    t.lathe([[0.13, 0], [0.13, 0.3], [0.09, 0.36], [0.11, 0.9], [0.09, 1.4], [0.13, 1.46], [0.16, 1.6]], sx * 1.15, base + 0.2, pz, LIME, 1, 12);
    t.box(0.42, 0.14, 0.42, sx * 1.15, base + 1.86, pz, TRIM);
  }
  t.box(3.0, 0.2, 2.1, 0, base + 2.03, 1.5, '#efe7d2');
  for (let i = 0; i < 3; i++) t.box(2.8 - i * 0.7, 0.18, 1.9 - i * 0.5, 0, base + 2.22 + i * 0.18, 1.5, i % 2 ? '#e2d6ba' : LIME);
  t.box(3.06, 0.06, 2.16, 0, base + 2.12, 1.5, TRIM);
  // The door, its stone frame, the lamp-lit god inside and marigolds over it.
  t.box(1.2, 1.75, 0.1, 0, base + 0.88, 0.47, STONE);
  t.box(0.86, 1.5, 0.06, 0, base + 0.78, 0.51, '#1c1210');
  t.rbox(0.42, 0.62, 0.05, 0, base + 0.62, 0.55, '#d8501e', 0.16, 3);
  for (const sx of [-1, 1]) t.ellipsoid(0.035, 0.03, 0.012, sx * 0.08, base + 0.74, 0.585, '#f2ecdc', 8);
  g.cylinder(0.05, 0.02, 0.3, base + 0.2, 0.62, '#c9893a', 10);
  g.add(new THREE.ConeGeometry(0.028, 0.1, 8), '#ffd27a', 0.3, base + 0.27, 0.62);
  for (let i = 0; i < 19; i++) {
    const u = i / 18 - 0.5;
    t.ellipsoid(0.055, 0.055, 0.05, u * 2.2, base + 1.86 - Math.abs(Math.sin((u + 0.5) * Math.PI * 3)) * 0.2, 2.38, i % 2 ? '#f0941e' : '#f4c430', 7);
  }
  // The bell, hung from the porch beam at a worshipper's reach.
  t.cylinder(0.012, 0.42, 0, base + 1.72, 1.9, '#4a4a4c', 6);
  t.lathe([[0.17, 0], [0.16, 0.03], [0.11, 0.1], [0.095, 0.2], [0.05, 0.26], [0.002, 0.28]], 0, base + 1.26, 1.9, GOLD, 1, 16);
  t.ellipsoid(0.03, 0.03, 0.03, 0, base + 1.25, 1.9, '#8a6a2a', 8);
  t.tube([[0, base + 1.24, 1.9], [0.005, base + 0.95, 1.9], [0, base + 0.62, 1.9]], 0.014, '#c8a878', 0.2, 6);
  t.ellipsoid(0.026, 0.05, 0.026, 0, base + 0.6, 1.9, '#c8402a', 8);
  // The lamp tower by the steps: a tapering stone post with brackets for a hundred lamps.
  t.surface = Surf.Rock;
  t.box(0.8, 0.3, 0.8, -1.75, 0.15, 3.35, STONE);
  t.cylinder(0.26, 2.5, -1.75, 1.55, 3.35, '#7a7266', 10, 0.15);
  for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + i * 0.5;
    const r = 0.27 - i * 0.02;
    t.box(0.09, 0.05, 0.16, -1.75 + Math.sin(a) * r, 0.65 + i * 0.44, 3.35 + Math.cos(a) * r, STONE, 0, a, 0);
  }
  t.cylinder(0.24, 0.1, -1.75, 2.85, 3.35, STONE, 10);
  t.surface = Surf.Generic;
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s));
  b.addBuilt(t.build(), m);
  glow.addBuilt(g.build(), m);
}
