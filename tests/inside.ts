import * as THREE from 'three';

const CELL = 0.5;
const cell = (u: number, v: number): number => (u + 2000) * 5000 + v + 2000;

/** Everything solid in a set, as triangles sorted into columns along each axis, to ask how deep inside something a point is. */
export class Solid {
  private readonly tri: number[] = [];
  private readonly columns = [new Map<number, number[]>(), new Map<number, number[]>(), new Map<number, number[]>()];

  /** Adds the part of a mesh that reaches into `near`. */
  add(m: THREE.Mesh, near: THREE.Box3): void {
    const p = m.geometry.getAttribute('position') as THREE.BufferAttribute;
    const ix = m.geometry.index;
    const flip = m.matrixWorld.determinant() < 0;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const box = new THREE.Box3();
    for (let i = 0, n = ix?.count ?? p.count; i + 2 < n; i += 3) {
      box.makeEmpty();
      v.forEach((q, k) => box.expandByPoint(q.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld)));
      if (!box.intersectsBox(near)) continue;
      const id = this.tri.length / 9;
      for (const q of flip ? [v[0]!, v[2]!, v[1]!] : v) this.tri.push(q.x, q.y, q.z);
      const [lo, hi, from, to] = [box.min.toArray(), box.max.toArray(), near.min.toArray(), near.max.toArray()];
      this.columns.forEach((column, axis) => {
        const [u, w] = [(axis + 1) % 3, (axis + 2) % 3];
        const span = (a: number): [number, number] => [Math.floor(Math.max(lo[a]!, from[a]!) / CELL), Math.floor(Math.min(hi[a]!, to[a]!) / CELL)];
        const [[u0, u1], [w0, w1]] = [span(u), span(w)];
        for (let a = u0; a <= u1; a++) for (let c = w0; c <= w1; c++) {
          const list = column.get(cell(a, c));
          if (list) list.push(id);
          else column.set(cell(a, c), [id]);
        }
      });
    }
  }

  /**
   * The way out of the solid thing a point is in, by the shortest of the three axes; 0 for a point in the open.
   * Surfaces are counted by which way they face, so pieces built into each other are one solid, and a sheet with two sides is none.
   * A pole or a pipe has no lids: one axis may find nothing at all, as long as the other two find walls all round.
   */
  depth(point: THREE.Vector3): number {
    const at = point.toArray();
    let best = Infinity;
    let open = 0;
    for (let axis = 0; axis < 3; axis++) {
      const [u, w] = [(axis + 1) % 3, (axis + 2) % 3];
      // A hair off the grid, so that no ray runs along an edge.
      const [pu, pw, pa] = [at[u]! + 1.37e-4, at[w]! + 2.11e-4, at[axis]!];
      const hits: Array<[number, number]> = [];
      for (const id of this.columns[axis]!.get(cell(Math.floor(pu / CELL), Math.floor(pw / CELL))) ?? []) {
        const t = (corner: number, a: number): number => this.tri[id * 9 + corner * 3 + a]!;
        const [au, aw, bu, bw, cu, cw] = [t(0, u), t(0, w), t(1, u), t(1, w), t(2, u), t(2, w)];
        const d = (bu - au) * (cw - aw) - (bw - aw) * (cu - au);
        if (Math.abs(d) < 1e-9) continue;
        const s = ((bu - pu) * (cw - pw) - (bw - pw) * (cu - pu)) / d;
        const r = ((cu - pu) * (aw - pw) - (cw - pw) * (au - pu)) / d;
        if (s >= 0 && r >= 0 && s + r <= 1) hits.push([s * t(0, axis) + r * t(1, axis) + (1 - s - r) * t(2, axis) - pa, Math.sign(d)]);
      }
      const [ahead, behind] = [wayOut(hits.filter(([h]) => h > 0)), wayOut(hits.filter(([h]) => h <= 0).map(([h, s]) => [-h, -s]))];
      if (ahead && behind) best = Math.min(best, ahead, behind);
      else if (ahead || behind || ++open > 1) return 0;
    }
    return best;
  }
}

/** How far along a ray the last solid around its start ends, 0 if it starts in none. */
function wayOut(hits: Array<[number, number]>): number {
  let around = hits.reduce((n, [, s]) => n + s, 0);
  if (around <= 0) return 0;
  for (const [h, s] of hits.sort((a, b) => a[0] - b[0])) {
    around -= s;
    if (around <= 0) return h;
  }
  return Infinity;
}

/** About `count` points of a skinned body, where its pose has them. */
export function skinPoints(m: THREE.SkinnedMesh, count: number): THREE.Vector3[] {
  m.skeleton.update();
  const p = m.geometry.getAttribute('position') as THREE.BufferAttribute;
  const out: THREE.Vector3[] = [];
  for (let i = 0, step = Math.max(1, Math.floor(p.count / count)); i < p.count; i += step) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    m.applyBoneTransform(i, v);
    out.push(v.applyMatrix4(m.matrixWorld));
  }
  return out;
}

/** Points along the edges of a mesh, about `gap` apart; only of triangles that reach into one of `boxes`, if any are given. */
export function edgePoints(m: THREE.Mesh, gap: number, boxes?: THREE.Box3[]): THREE.Vector3[] {
  const taken = new Set<string>();
  const p = m.geometry.getAttribute('position') as THREE.BufferAttribute;
  const ix = m.geometry.index;
  const out: THREE.Vector3[] = [];
  const t = new THREE.Triangle();
  for (let i = 0, n = ix?.count ?? p.count; i + 2 < n; i += 3) {
    const v = [t.a, t.b, t.c];
    v.forEach((q, k) => q.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld));
    if (boxes && !boxes.some((b) => b.intersectsTriangle(t))) continue;
    v.forEach((q, k) => {
      const to = v[(k + 1) % 3]!;
      const steps = Math.min(60, Math.ceil(q.distanceTo(to) / gap));
      for (let s = 0; s < steps; s++) {
        const at = q.clone().lerp(to, s / steps);
        const key = `${Math.round((2 * at.x) / gap)},${Math.round((2 * at.y) / gap)},${Math.round((2 * at.z) / gap)}`;
        if (!taken.has(key)) out.push(at);
        taken.add(key);
      }
    });
  }
  return out;
}
