import * as THREE from 'three';
import type { GeoBuilder } from './geo';

/** How far two faces may turn from each other and still shade as one smooth surface. */
const SMOOTH = Math.cos(0.75);

/**
 * A cross-section drawn out along z: the shoulder of a coach, a kerb, a roof sheet. `path` runs so that
 * the outside is on its left (up a wall that faces -x, over the roof, down the wall that faces +x).
 */
export function drawOut(b: GeoBuilder, path: ReadonlyArray<readonly [number, number]>, z0: number, z1: number, colour: THREE.ColorRepresentation): void {
  const face = path.slice(1).map(([x, y], i) => {
    const [dx, dy] = [x - path[i]![0], y - path[i]![1]];
    const l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l] as const;
  });
  const at = (i: number, k: number): readonly [number, number] => {
    const [n, o] = [face[i]!, face[k]];
    if (!o || n[0] * o[0] + n[1] * o[1] < SMOOTH) return n;
    const l = Math.hypot(n[0] + o[0], n[1] + o[1]);
    return [(n[0] + o[0]) / l, (n[1] + o[1]) / l];
  };
  const [pos, nor]: [number[], number[]] = [[], []];
  for (let i = 0; i < face.length; i++) {
    const [p, q] = [path[i]!, path[i + 1]!];
    const [np, nq] = [at(i, i - 1), at(i, i + 1)];
    for (const [v, n, z] of [[p, np, z0], [p, np, z1], [q, nq, z0], [q, nq, z0], [p, np, z1], [q, nq, z1]] as const) {
      pos.push(v[0], v[1], z);
      nor.push(n[0], n[1], 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  b.add(g, colour, 0, 0, 0);
}
