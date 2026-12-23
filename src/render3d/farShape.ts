import * as THREE from 'three';

/**
 * A rough copy of a small, finely made shape, for seeing it from across the street or further and
 * for its shadow: corners within `cell` metres of each other become one, and whatever that leaves
 * without any width is dropped. Colours, normals and surfaces are those of the corners it kept.
 */
export function farShape(geo: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const pos = src.getAttribute('position') as THREE.BufferAttribute;
  const end = Math.min(pos.count, src.drawRange.start + src.drawRange.count);
  /** A place in the grid as one number; the shapes are a few metres across. */
  const step = (v: number): number => Math.floor(v / cell) + 1024;
  const cells = new Map<number, number>();
  const sum: number[] = [];
  const of = new Int32Array(pos.count);
  for (let i = src.drawRange.start; i < end; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const key = (step(x) * 2048 + step(y)) * 2048 + step(z);
    let c = cells.get(key);
    if (c === undefined) {
      c = cells.size;
      cells.set(key, c);
      sum.push(0, 0, 0, 0);
    }
    sum[c * 4]! += x;
    sum[c * 4 + 1]! += y;
    sum[c * 4 + 2]! += z;
    sum[c * 4 + 3]! += 1;
    of[i] = c;
  }
  const at = (c: number, k: number): number => sum[c * 4 + k]! / sum[c * 4 + 3]!;

  // Of the triangles that now join the same three corners, the biggest one gives the colour.
  const [a, b, c, ab, ac] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const kept = new Map<number, { i: number; area: number }>();
  const many = cells.size;
  const join = (u: number, v: number, w: number): number => (u * many + v) * many + w;
  for (let i = src.drawRange.start; i + 2 < end; i += 3) {
    const [p, q, r] = [of[i]!, of[i + 1]!, of[i + 2]!];
    if (p === q || q === r || p === r) continue;
    a!.fromBufferAttribute(pos, i);
    b!.fromBufferAttribute(pos, i + 1);
    c!.fromBufferAttribute(pos, i + 2);
    const area = ab!.subVectors(b!, a!).cross(ac!.subVectors(c!, a!)).length();
    const low = Math.min(p, q, r);
    const key = low === p ? join(p, q, r) : low === q ? join(q, r, p) : join(r, p, q);
    const was = kept.get(key);
    if (!was || area > was.area) kept.set(key, { i, area });
  }

  const from = [...kept.values()].flatMap((k) => [k.i, k.i + 1, k.i + 2]);
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) {
    const s = attr as THREE.BufferAttribute;
    const arr = new (s.array.constructor as new (n: number) => THREE.TypedArray)(from.length * s.itemSize);
    from.forEach((v, n) => {
      for (let k = 0; k < s.itemSize; k++) arr[n * s.itemSize + k] = name === 'position' ? at(of[v]!, k) : s.array[v * s.itemSize + k]!;
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, s.itemSize, s.normalized));
  }
  if (src !== geo) src.dispose();
  return out;
}

/**
 * Which corners of a merged geometry to draw, as [from, to) runs (GeoBuilder.build with `tiers`):
 * its fine parts come first and their rough copies last, with everything shared between them.
 */
export interface Tiers {
  /** From close by: everything but the rough copies. */
  near: readonly [number, number];
  /** From far off: rough copies in place of the fine parts. */
  far: readonly [number, number];
  /** For the shadow: the parts big enough to cast one, and the rough copies. */
  cast: readonly [number, number];
}

export const tiersOf = (geo: THREE.BufferGeometry): Tiers | undefined => geo.userData.tiers as Tiers | undefined;

/** Leaves the geometry drawing its close-up parts, which is what any other view of it wants. */
export function drawNear(geo: THREE.BufferGeometry): void {
  const t = tiersOf(geo);
  if (t) geo.setDrawRange(t.near[0], t.near[1] - t.near[0]);
}

/** Makes a mesh's shadow come from the casting parts of its geometry alone, whichever it has at the time. */
export function castLess(mesh: THREE.Mesh): void {
  mesh.onBeforeShadow = (_r, _o, _c, _s, geo) => {
    const t = tiersOf(geo as THREE.BufferGeometry);
    if (t) geo.setDrawRange(t.cast[0], t.cast[1] - t.cast[0]);
  };
  mesh.onAfterShadow = (_r, _o, _c, _s, geo) => drawNear(geo as THREE.BufferGeometry);
}

/**
 * Draws a street block's rough copies while the whole of it is more than `far()` metres from the
 * eye. The block runs `length` metres along -z from where the mesh stands.
 */
export function roughFar(mesh: THREE.Mesh, length: number, far: () => number): void {
  mesh.onBeforeRender = (_r, _s, camera, geo) => {
    const t = tiersOf(geo as THREE.BufferGeometry);
    if (!t) return;
    const ahead = camera.matrixWorld.elements[14]! - mesh.position.z;
    const [from, to] = Math.max(ahead, -length - ahead) > far() ? t.far : t.near;
    geo.setDrawRange(from, to - from);
  };
  mesh.onAfterRender = (_r, _s, _c, geo) => drawNear(geo as THREE.BufferGeometry);
}
