import * as THREE from 'three';

/**
 * Finds z-fighting: pairs of triangles that lie in the same plane, face the same way and overlap,
 * so the depth test can't tell which is in front and the surface flickers as the camera moves.
 * Triangles closer than `eps` metres along the normal count as the same plane.
 */
export interface Fight {
  a: string;
  b: string;
  normal: [number, number, number];
  at: [number, number, number];
  area: number;
  /** The two triangles, for debugging. */
  tris?: string[];
}

interface Tri {
  src: string;
  p: THREE.Vector3[];
  n: THREE.Vector3;
  d: number;
  /** 2D coordinates in the plane. */
  q: Array<[number, number]>;
  min: [number, number];
  max: [number, number];
}

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

function tris(src: string, g: THREE.BufferGeometry, m: THREE.Matrix4 | null, out: Tri[]): void {
  const pos = g.getAttribute('position');
  if (!pos) return;
  const idx = g.index;
  const n = idx ? idx.count : pos.count;
  const v = (i: number): THREE.Vector3 => {
    const k = idx ? idx.getX(i) : i;
    const p = new THREE.Vector3(pos.getX(k), pos.getY(k), pos.getZ(k));
    return m ? p.applyMatrix4(m) : p;
  };
  for (let i = 0; i + 2 < n; i += 3) {
    const p = [v(i), v(i + 1), v(i + 2)];
    const nrm = new THREE.Vector3().subVectors(p[1]!, p[0]!).cross(new THREE.Vector3().subVectors(p[2]!, p[0]!));
    const area2 = nrm.length();
    if (area2 < 1e-4) continue;
    nrm.divideScalar(area2);
    // Plane basis: drop the axis the normal points along most.
    const ax = Math.abs(nrm.x) > Math.abs(nrm.y) ? (Math.abs(nrm.x) > Math.abs(nrm.z) ? 0 : 2) : Math.abs(nrm.y) > Math.abs(nrm.z) ? 1 : 2;
    const u = ax === 0 ? 'y' : 'x';
    const w = ax === 2 ? 'y' : 'z';
    const q = p.map((pt) => [pt[u], pt[w]] as [number, number]);
    out.push({
      src,
      p,
      n: nrm,
      d: nrm.dot(p[0]!),
      q,
      min: [Math.min(q[0]![0], q[1]![0], q[2]![0]), Math.min(q[0]![1], q[1]![1], q[2]![1])],
      max: [Math.max(q[0]![0], q[1]![0], q[2]![0]), Math.max(q[0]![1], q[1]![1], q[2]![1])],
    });
  }
}

/** Area of the overlap of two triangles in 2D (convex clipping). */
function overlap(a: Array<[number, number]>, b: Array<[number, number]>): number {
  const ccw = (t: Array<[number, number]>): Array<[number, number]> => {
    const s = (t[1]![0] - t[0]![0]) * (t[2]![1] - t[0]![1]) - (t[1]![1] - t[0]![1]) * (t[2]![0] - t[0]![0]);
    return s < 0 ? [t[0]!, t[2]!, t[1]!] : t;
  };
  let poly = ccw(a);
  const clip = ccw(b);
  for (let i = 0; i < 3 && poly.length; i++) {
    const c0 = clip[i]!;
    const c1 = clip[(i + 1) % 3]!;
    const inside = (p: [number, number]): number => (c1[0] - c0[0]) * (p[1] - c0[1]) - (c1[1] - c0[1]) * (p[0] - c0[0]);
    const next: Array<[number, number]> = [];
    for (let j = 0; j < poly.length; j++) {
      const p = poly[j]!;
      const q = poly[(j + 1) % poly.length]!;
      const ip = inside(p);
      const iq = inside(q);
      if (ip >= 0) next.push(p);
      if ((ip >= 0) !== (iq >= 0)) {
        const t = ip / (ip - iq);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    poly = next;
  }
  let area = 0;
  for (let j = 0; j < poly.length; j++) {
    const p = poly[j]!;
    const q = poly[(j + 1) % poly.length]!;
    area += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(area) / 2;
}

/**
 * Checks a set of named meshes for z-fighting. `minArea` ignores slivers (square metres).
 * Pairs of triangles from the same convex part never overlap, so any overlap is between parts.
 */
const centroidV = new THREE.Vector3();
function centroid(t: Tri): THREE.Vector3 {
  return centroidV.copy(t.p[0]!).add(t.p[1]!).add(t.p[2]!).divideScalar(3);
}

export function findFights(parts: Array<{ name: string; geo: THREE.BufferGeometry; matrix?: THREE.Matrix4 }>, eps = 0.0008, minArea = 0.01): Fight[] {
  const all: Tri[] = [];
  for (const p of parts) tris(p.name, p.geo, p.matrix ?? null, all);
  // Bucket by quantised normal and plane offset; check the neighbouring offset bucket too.
  const key = (t: Tri, dOff = 0): string => `${Math.round(t.n.x * 50)},${Math.round(t.n.y * 50)},${Math.round(t.n.z * 50)}|${Math.round(t.d / eps) + dOff}`;
  const buckets = new Map<string, Tri[]>();
  for (const t of all) {
    const k = key(t);
    const list = buckets.get(k) ?? [];
    list.push(t);
    buckets.set(k, list);
  }
  const fights: Fight[] = [];
  const seen = new Set<string>();
  // A face buried inside a solid part (the back of a window frame inside the wall) is never seen,
  // so it can't flicker: cast a short ray out of the face and see whether it leaves a solid first.
  const meshes = parts.map((p) => {
    const m = new THREE.Mesh(p.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    if (p.matrix) m.applyMatrix4(p.matrix);
    m.updateMatrixWorld(true);
    return m;
  });
  const ray = new THREE.Raycaster();
  const buried = (at: THREE.Vector3, n: THREE.Vector3): boolean => {
    ray.set(at.clone().addScaledVector(n, 0.0015), n);
    ray.far = 60;
    const hit = ray.intersectObjects(meshes, false)[0];
    return !!hit && !!hit.face && hit.face.normal.clone().transformDirection(hit.object.matrixWorld).dot(n) > 0.5;
  };
  for (const t of all) {
    for (const off of [0, 1]) {
      const list = buckets.get(key(t, off));
      if (!list) continue;
      for (const o of list) {
        if (o === t || Math.abs(o.d - t.d) > eps || o.n.dot(t.n) < 0.999) continue;
        if (o.max[0] <= t.min[0] || o.min[0] >= t.max[0] || o.max[1] <= t.min[1] || o.min[1] >= t.max[1]) continue;
        // Two planes a degree or two apart can match in offset at the origin and still lie
        // centimetres apart where the triangles are: measure the gap at each triangle instead.
        if (Math.abs(t.n.dot(centroid(o)) - t.d) > eps * 2 || Math.abs(o.n.dot(centroid(t)) - o.d) > eps * 2) continue;
        const a = overlap(t.q, o.q);
        if (a < minArea) continue;
        const id = t.p[0]!.toArray().join() + o.p[0]!.toArray().join();
        const id2 = o.p[0]!.toArray().join() + t.p[0]!.toArray().join();
        if (seen.has(id) || seen.has(id2)) continue;
        seen.add(id);
        const c = t.p[0]!.clone().add(t.p[1]!).add(t.p[2]!).divideScalar(3);
        if (buried(c, t.n)) continue;
        fights.push({ a: t.src, b: o.src, normal: [t.n.x, t.n.y, t.n.z].map((x) => Math.round(x * 100) / 100) as [number, number, number], at: [c.x, c.y, c.z].map((x) => Math.round(x * 100) / 100) as [number, number, number], area: a, tris: [t, o].map((q) => q.p.map((v) => v.toArray().map((n) => n.toFixed(3)).join(',')).join(' | ')) });
      }
    }
  }
  void AXES;
  return fights;
}
