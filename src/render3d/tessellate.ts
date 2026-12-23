import * as THREE from 'three';
import { drawNear, tiersOf, type Tiers } from './farShape';

/**
 * Cuts the long triangles of a street block across the road every `step` metres, so walls, kerbs,
 * verges and the road itself have corners to follow a winding road with (see bend.ts). A wall 24 m
 * long with corners only at its ends would cut straight across the bend its neighbours follow.
 *
 * Only triangles longer than a step and a half along z are cut; everything else is copied as it is.
 * Works on any attributes (they are blended along the cut edges) and returns a geometry with no
 * index. Returns the same geometry when nothing needed cutting.
 */
export function cutAlongRoad(geo: THREE.BufferGeometry, step: number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!pos || pos.count === 0) return geo;
  const index = geo.getIndex();
  const count = index ? index.count : pos.count;
  const at = (i: number): number => (index ? index.getX(i) : i);
  const long = step * 1.5;
  let any = false;
  for (let i = 0; i < count && !any; i += 3) {
    const a = pos.getZ(at(i));
    const b = pos.getZ(at(i + 1));
    const c = pos.getZ(at(i + 2));
    any = Math.max(a, b, c) - Math.min(a, b, c) > long;
  }
  if (!any) return geo;

  const names = Object.keys(geo.attributes);
  const attrs = names.map((n) => geo.getAttribute(n) as THREE.BufferAttribute);
  const size = attrs.reduce((n, a) => n + a.itemSize, 0);
  let zAt = 0;
  for (let k = 0; k < names.length && names[k] !== 'position'; k++) zAt += attrs[k]!.itemSize;
  zAt += 2;
  type V = number[];
  const read = (i: number): V => {
    const v: V = [];
    for (const a of attrs) for (let c = 0; c < a.itemSize; c++) v.push(a.array[i * a.itemSize + c]!);
    return v;
  };
  const out: number[] = [];
  const mix = (p: V, q: V, z: number): V => {
    const t = (z - p[zAt]!) / (q[zAt]! - p[zAt]!);
    const v = p.map((x, k) => x + (q[k]! - x) * t);
    v[zAt] = z;
    return v;
  };
  /** The part of a convex polygon on one side of the plane at z. */
  const clip = (poly: V[], z: number, above: boolean): V[] => {
    const res: V[] = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      const pin = above ? p[zAt]! >= z : p[zAt]! <= z;
      const qin = above ? q[zAt]! >= z : q[zAt]! <= z;
      if (pin) res.push(p);
      if (pin !== qin) res.push(mix(p, q, z));
    }
    return res;
  };
  const fan = (poly: V[]): void => {
    for (let i = 1; i + 1 < poly.length; i++) {
      for (const v of [poly[0]!, poly[i]!, poly[i + 1]!]) for (const x of v) out.push(x);
    }
  };
  // Where each run of the parts begins and ends moves along with the corners added before it.
  const tiers = tiersOf(geo);
  const moved = new Map<number, number>(tiers ? Object.values(tiers).flatMap((t: Tiers['near']) => [[t[0], 0], [t[1], 0]] as const) : []);
  for (let i = 0; i < count; i += 3) {
    if (moved.has(i)) moved.set(i, out.length / size);
    const tri = [read(at(i)), read(at(i + 1)), read(at(i + 2))];
    const zs = tri.map((v) => v[zAt]!);
    const lo = Math.min(...zs);
    const hi = Math.max(...zs);
    if (hi - lo <= long) {
      fan(tri);
      continue;
    }
    // Slices narrower than a tenth of a step go in with their neighbour.
    let rest: V[] = tri;
    for (let k = Math.floor(lo / step) + 1; k * step < hi - step * 0.1; k++) {
      const z = k * step;
      if (z - lo < step * 0.1) continue;
      fan(clip(rest, z, false));
      rest = clip(rest, z, true);
    }
    fan(rest);
  }
  const n = out.length / size;
  moved.set(count, n);
  const g = new THREE.BufferGeometry();
  let offset = 0;
  attrs.forEach((a, k) => {
    const Ctor = a.array.constructor as new (n: number) => THREE.TypedArray;
    const arr = new Ctor(n * a.itemSize);
    for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = out[i * size + offset + c]!;
    g.setAttribute(names[k]!, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
    offset += a.itemSize;
  });
  g.userData = { ...geo.userData };
  if (tiers) {
    const run = ([from, to]: Tiers['near']): Tiers['near'] => [moved.get(from)!, moved.get(to)!];
    g.userData.tiers = { near: run(tiers.near), far: run(tiers.far), cast: run(tiers.cast) } satisfies Tiers;
    drawNear(g);
  }
  g.computeBoundingSphere();
  geo.dispose();
  return g;
}
