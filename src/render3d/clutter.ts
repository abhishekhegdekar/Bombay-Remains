import * as THREE from 'three';

/**
 * What is really standing in a place, from the triangles that are drawn: every drum, slab, post and sign,
 * whether or not it stops anybody walking. A scene played where the fight happens to be asks it
 * where a camera can stand and see (wolfFilm.ts). Built once, in a few milliseconds, and thrown away.
 */

const CELL = 0.2;
/** Each cell is a column of slabs this high, one bit each: 24 of them, from the floor up. */
const SLAB = 0.15;
const SLABS = 24;
/** Lower than this is the floor, a kerb or a mat. */
const FLOOR = 0.2;

export class Clutter {
  private readonly n: number;
  private readonly cells: Uint32Array;
  private readonly x0: number;
  private readonly z0: number;

  /** Everything still and solid under `root` within `reach` of (cx, cz), in the scene's own metres. */
  constructor(root: THREE.Object3D, cx: number, cz: number, reach: number, skip: ReadonlySet<THREE.Object3D> = new Set()) {
    this.n = Math.ceil((reach * 2) / CELL);
    this.cells = new Uint32Array(this.n * this.n);
    this.x0 = cx - reach;
    this.z0 = cz - reach;
    const visit = (o: THREE.Object3D): void => {
      if (!o.visible || skip.has(o)) return;
      if (o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh)) this.add(o as THREE.Mesh);
      o.children.forEach(visit);
    };
    visit(root);
  }

  private add(mesh: THREE.Mesh): void {
    const mat = mesh.material as THREE.Material;
    if (Array.isArray(mat) || !mat.visible || mat.transparent || !mat.depthWrite) return;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) return;
    const sway = mesh.geometry.getAttribute('sway');
    const index = mesh.geometry.getIndex();
    const count = index ? index.count : pos.count;
    const times = mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
    const m = new THREE.Matrix4();
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
    mesh.updateWorldMatrix(true, false);
    const hi = this.n * CELL;
    for (let k = 0; k < times; k++) {
      if (mesh instanceof THREE.InstancedMesh) {
        mesh.getMatrixAt(k, m);
        m.premultiply(mesh.matrixWorld);
      } else m.copy(mesh.matrixWorld);
      for (let i = 0; i + 2 < count; i += 3) {
        let [x0, x1, y0, y1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
        let leaf = false;
        for (let j = 0; j < 3; j++) {
          const a = index ? index.getX(i + j) : i + j;
          const p = v[j]!.fromBufferAttribute(pos, a).applyMatrix4(m);
          if (sway && sway.getX(a) > 0.01) leaf = true;
          x0 = Math.min(x0, p.x - this.x0);
          x1 = Math.max(x1, p.x - this.x0);
          z0 = Math.min(z0, p.z - this.z0);
          z1 = Math.max(z1, p.z - this.z0);
          y0 = Math.min(y0, p.y);
          y1 = Math.max(y1, p.y);
        }
        if (x1 < 0 || z1 < 0 || x0 > hi || z0 > hi || y1 < FLOOR || y0 > SLAB * SLABS || (leaf && y1 < 0.8)) continue;
        this.fill(v, Math.max(x1 - x0, z1 - z0, Math.min(y1, 4) - y0));
      }
    }
  }

  /** Marks the cells one triangle passes through, by points closer together than a cell. */
  private fill([a, b, c]: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3], size: number): void {
    const steps = Math.min(120, Math.max(1, Math.ceil(size / (CELL * 0.75))));
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
      const [u, w] = [i / steps, j / steps];
      const y = a.y + (b.y - a.y) * u + (c.y - a.y) * w;
      const up = Math.floor(y / SLAB);
      if (y < FLOOR || up >= SLABS) continue;
      const gx = Math.floor((a.x + (b.x - a.x) * u + (c.x - a.x) * w - this.x0) / CELL);
      const gz = Math.floor((a.z + (b.z - a.z) * u + (c.z - a.z) * w - this.z0) / CELL);
      if (gx >= 0 && gz >= 0 && gx < this.n && gz < this.n) this.cells[gz * this.n + gx]! |= 1 << up;
    }
  }

  /** Is there anything at this point? */
  at(x: number, y: number, z: number): boolean {
    const gx = Math.floor((x - this.x0) / CELL);
    const gz = Math.floor((z - this.z0) / CELL);
    const up = Math.floor(y / SLAB);
    if (gx < 0 || gz < 0 || gx >= this.n || gz >= this.n || up < 0 || up >= SLABS) return false;
    return (this.cells[gz * this.n + gx]! & (1 << up)) !== 0;
  }

  /** Does anything stand on this round of floor, up to `top` metres? */
  stands(x: number, z: number, r: number, top: number): boolean {
    // Cell by cell, not by steps of a cell's size: those can step over one that starts on a round number.
    const [cx, cz, far] = [(x - this.x0) / CELL, (z - this.z0) / CELL, r / CELL];
    let mask = 0;
    for (let up = Math.floor(FLOOR / SLAB); up < SLABS && up * SLAB < top; up++) mask |= 1 << up;
    for (let gx = Math.max(0, Math.floor(cx - far)); gx <= Math.min(this.n - 1, cx + far); gx++) {
      for (let gz = Math.max(0, Math.floor(cz - far)); gz <= Math.min(this.n - 1, cz + far); gz++) {
        const [dx, dz] = [Math.max(gx - cx, cx - gx - 1, 0), Math.max(gz - cz, cz - gz - 1, 0)];
        if (dx * dx + dz * dz <= far * far && (this.cells[gz * this.n + gx]! & mask) !== 0) return true;
      }
    }
    return false;
  }

  /** How much of the way from `a` towards `b` is clear: 1 when nothing is between them. */
  sees(a: THREE.Vector3, b: THREE.Vector3): number {
    const n = Math.ceil(a.distanceTo(b) / (CELL * 0.6));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      if (this.at(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k)) return k;
    }
    return 1;
  }
}
