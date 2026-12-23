import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/** A cloth laid over things: where it lies, what is under it, and how it is sewn. */
export interface Cloth {
  /** Its two edges across and its two edges along, in the space of the points under it. */
  x: readonly [number, number];
  z: readonly [number, number];
  /** What it lies on where nobody is: height there, or lower where it may hang down. */
  floor: (x: number, z: number) => number;
  /** Patches, across by along, and the thread between them. */
  patches: readonly string[];
  thread: string;
  patch: number;
}

const CELL = 0.016;
/** How far it stays off what is under it. */
const LOFT = 0.014;

/**
 * A quilt laid over somebody lying still. It takes the highest point under every bit of itself, is
 * pulled taut between them, and sags where nothing holds it up.
 */
export function quilt(b: GeoBuilder, under: Iterable<THREE.Vector3>, o: Cloth): void {
  const nx = Math.round((o.x[1] - o.x[0]) / CELL);
  const nz = Math.round((o.z[1] - o.z[0]) / CELL);
  const at = (i: number, j: number): number => j * (nx + 1) + i;
  const xs = (i: number): number => o.x[0] + (i / nx) * (o.x[1] - o.x[0]);
  const zs = (j: number): number => o.z[0] + (j / nz) * (o.z[1] - o.z[0]);
  const low = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) low[at(i, j)] = o.floor(xs(i), zs(j)) + LOFT * 0.4;
  for (const p of under) {
    const i0 = Math.round(((p.x - o.x[0]) / (o.x[1] - o.x[0])) * nx);
    const j0 = Math.round(((p.z - o.z[0]) / (o.z[1] - o.z[0])) * nz);
    // (Points are sparser than the cloth is fine: each holds up the cells round it.)
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
      if (i < 0 || j < 0 || i > nx || j > nz) continue;
      const k = at(i, j);
      low[k] = Math.max(low[k]!, p.y + LOFT);
    }
  }
  let h = low.slice();
  let to = h.slice();
  for (let n = 0; n < 60; n++) {
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      let sum = 0;
      let c = 0;
      for (const [q, r] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]] as const) {
        if (q < 0 || r < 0 || q > nx || r > nz) continue;
        sum += h[at(q, r)]!;
        c++;
      }
      to[at(i, j)] = Math.max(low[at(i, j)]!, sum / c - 0.0006);
    }
    [h, to] = [to, h];
  }
  const p = new Float32Array(h.length * 3);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) p.set([xs(i), h[at(i, j)]!, zs(j)], at(i, j) * 3);
  const index: number[] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) index.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.BufferAttribute(p, 3));
  sheet.setIndex(index);
  sheet.computeVertexNormals();
  const normal = sheet.getAttribute('normal');
  // Sewn from patches, a running stitch round each; the back of it is the same cloth, darker.
  const n = index.length;
  const pos = new Float32Array(n * 6);
  const nor = new Float32Array(n * 6);
  const col = new Float32Array(n * 6);
  const c = new THREE.Color();
  const thread = new THREE.Color(o.thread);
  const per = Math.max(2, Math.round(o.patch / CELL));
  for (let f = 0; f < n; f += 3) {
    const cell = Math.floor(f / 6);
    const [i, j] = [cell % nx, Math.floor(cell / nx)];
    const seam = i % per === 0 || j % per === 0;
    const which = Math.floor(i / per) * 3 + Math.floor(j / per) * 5 + (Math.floor(i / per) % 2);
    c.set(o.patches[which % o.patches.length]!);
    // (The thread shows on every other cell of a seam, half sunk in the cloth.)
    if (seam) c.lerp(thread, (i + j) % 2 ? 0.35 : 0.1).multiplyScalar(0.86);
    for (let v = 0; v < 3; v++) {
      const a = index[f + v]!;
      const back = n + f + (2 - v);
      for (let k = 0; k < 3; k++) {
        pos[(f + v) * 3 + k] = p[a * 3 + k]!;
        pos[back * 3 + k] = p[a * 3 + k]! - (k === 1 ? 0.006 : 0);
        nor[(f + v) * 3 + k] = normal.getComponent(a, k);
        nor[back * 3 + k] = -normal.getComponent(a, k);
        const v3 = k === 0 ? c.r : k === 1 ? c.g : c.b;
        col[(f + v) * 3 + k] = v3;
        col[back * 3 + k] = v3 * 0.6;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const was = b.surface;
  b.surface = Surf.Fabric;
  b.addBuilt(g, new THREE.Matrix4());
  b.surface = was;
  sheet.dispose();
  g.dispose();
}
