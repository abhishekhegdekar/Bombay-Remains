import * as THREE from 'three';
import { castLess, drawNear, tiersOf, type Tiers } from './farShape';

/** Fewer triangles than this are not worth another draw call. */
const FEW = 900;

/**
 * A whole place merged into one mesh is drawn in full wherever you look. This cuts it into squares of
 * `size` metres, each a mesh of its own, so the squares behind you cost nothing and those further
 * than `far` metres use their rough copies. The parts stay sorted for the shadow (see Tiers).
 */
export function inCells(geo: THREE.BufferGeometry, mat: THREE.Material, size: number, far = 34): THREE.Group {
  const out = new THREE.Group();
  const t = tiersOf(geo);
  const src = geo.index ? geo.toNonIndexed() : geo;
  const pos = src.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!pos?.count) return out;
  // The runs of parts, in order: fine, rest, cast, rough.
  const ends = t ? [t.far[0], t.cast[0], t.near[1], t.cast[1]] : [0, 0, pos.count, pos.count];

  src.computeBoundingBox();
  const { min, max } = src.boundingBox!;
  const many = pos.count / 3;
  const nx = Math.max(1, Math.ceil((max.x - min.x) / size));
  const nz = Math.max(1, Math.ceil((max.z - min.z) / size));
  const cellOf = new Uint16Array(many);
  const count = new Uint32Array(nx * nz);
  for (let k = 0; k < many; k++) {
    const i = k * 3;
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3 - min.x;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3 - min.z;
    const c = Math.min(nx - 1, Math.floor(x / size)) * nz + Math.min(nz - 1, Math.floor(z / size));
    cellOf[k] = c;
    count[c]!++;
  }
  // A square with next to nothing in it goes with the fullest one beside it.
  const home = Array.from(count, (n, c) => {
    if (n >= FEW) return c;
    const [cx, cz] = [Math.floor(c / nz), c % nz];
    let best = c;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [x, z] = [cx + dx, cz + dz];
      if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
      const o = x * nz + z;
      if (count[o]! > Math.max(count[best]!, FEW - 1)) best = o;
    }
    return best;
  });
  const mine = new Map<number, { tris: number[]; runs: [number, number, number, number] }>();
  let run = 0;
  for (let k = 0; k < many; k++) {
    while (run < 3 && k * 3 >= ends[run]!) run++;
    const c = home[cellOf[k]!]!;
    let m = mine.get(c);
    if (!m) mine.set(c, (m = { tris: [], runs: [0, 0, 0, 0] }));
    m.tris.push(k);
    m.runs[run]! += 3;
  }

  const eye = new THREE.Vector3();
  for (const { tris, runs } of mine.values()) {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(src.attributes) as Array<[string, THREE.BufferAttribute]>) {
      const w = a.itemSize * 3;
      const arr = new (a.array.constructor as new (n: number) => THREE.TypedArray)(tris.length * w);
      tris.forEach((k, n) => {
        for (let j = 0; j < w; j++) arr[n * w + j] = a.array[k * w + j]!;
      });
      g.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
    }
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    if (t) {
      const [fine, rest, cast, rough] = runs;
      const tiers: Tiers = { near: [0, fine + rest + cast], far: [fine, fine + rest + cast + rough], cast: [fine + rest, fine + rest + cast + rough] };
      g.userData.tiers = tiers;
      drawNear(g);
      castLess(m);
      if (fine) {
        const { center, radius } = g.boundingSphere!;
        m.onBeforeRender = (_r, _s, camera) => {
          if (eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(center) - radius > far) g.setDrawRange(tiers.far[0], tiers.far[1] - tiers.far[0]);
        };
        m.onAfterRender = () => drawNear(g);
      }
    }
    out.add(m);
  }
  if (src !== geo) src.dispose();
  geo.dispose();
  return out;
}

/** Lets go of what a group from `inCells` holds; the material is not its own. */
export function dropCells(g: THREE.Group): void {
  for (const m of g.children) (m as THREE.Mesh).geometry.dispose();
  g.clear();
}
