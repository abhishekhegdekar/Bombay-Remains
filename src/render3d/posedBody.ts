import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { faceOffset, type Curl } from './faceMorph';
import { Figure } from './rig';

/** Bodies held still: a posed figure copied into plain geometry. */

/** Bakes a posed figure into a static builder (for road obstacles), at (x, z) turned by ry. */
/** A copy of a morphing face with its current shape weights applied and the targets dropped. */
export function frozenFace(m: THREE.Mesh): THREE.BufferGeometry {
  const g = m.geometry.clone();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const targets = g.morphAttributes.position ?? [];
  const inf = m.morphTargetInfluences ?? [];
  targets.forEach((t, k) => {
    const w = inf[k] ?? 0;
    if (!w) return;
    for (let i = 0; i < pos.array.length; i++) (pos.array as Float32Array)[i]! += (t.array[i] as number) * w;
  });
  if (g.getAttribute('aFaceI')) {
    const d = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      faceOffset(m.geometry, i, inf, d, m.userData.curl as Curl | undefined);
      if (d.x || d.y || d.z) pos.setXYZ(i, pos.getX(i) + d.x, pos.getY(i) + d.y, pos.getZ(i) + d.z);
    }
    stripFace(g);
  }
  g.morphAttributes = {};
  g.morphTargetsRelative = false;
  return g;
}

/** Drops a body's face attributes and data from a copy that bakes its face in. */
function stripFace(g: THREE.BufferGeometry): void {
  g.deleteAttribute('aFaceI');
  g.deleteAttribute('aFaceW');
  // A clone shares its source's userData: give the copy its own before dropping the face.
  const { face: _f, faceScale: _s, ...rest } = g.userData;
  g.userData = rest;
}

/** Every point of a posed skin as it is now, in the space of `within`; `skip`: bones whose points are left out. */
export function skinIn(body: THREE.SkinnedMesh, within: THREE.Object3D, skip?: ReadonlySet<THREE.Bone>): THREE.Vector3[] {
  within.updateWorldMatrix(true, true);
  const to = within.matrixWorld.clone().invert().multiply(body.matrixWorld);
  const g = posedBody(body);
  const p = g.getAttribute('position');
  const bone = body.geometry.getAttribute('skinIndex');
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < p.count; i++) if (!skip?.has(body.skeleton.bones[bone.getX(i)]!)) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(to));
  g.dispose();
  return out;
}

/** A plain copy of a skinned body as it is posed right now: face shapes applied, then skinned. */
export function posedBody(body: THREE.SkinnedMesh): THREE.BufferGeometry {
  const src = body.geometry;
  const g = src.clone();
  g.deleteAttribute('skinIndex');
  g.deleteAttribute('skinWeight');
  stripFace(g);
  const morphs = src.morphAttributes.position ?? [];
  const inf = body.morphTargetInfluences ?? [];
  g.morphAttributes = {};
  body.skeleton.update();
  const mats = body.skeleton.bones.map((bone, i) =>
    new THREE.Matrix4().multiplyMatrices(body.bindMatrixInverse, bone.matrixWorld).multiply(body.skeleton.boneInverses[i]!).multiply(body.bindMatrix),
  );
  const nmats = mats.map((m) => new THREE.Matrix3().getNormalMatrix(m));
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const idx = src.getAttribute('skinIndex');
  const wt = src.getAttribute('skinWeight');
  const v = new THREE.Vector3();
  const a = new THREE.Vector3();
  const o = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    o.fromBufferAttribute(pos, i);
    morphs.forEach((m, k) => {
      const w = inf[k] ?? 0;
      if (w) o.set(o.x + m.getX(i) * w, o.y + m.getY(i) * w, o.z + m.getZ(i) * w);
    });
    if (src.userData.face) o.add(faceOffset(src, i, inf, a, body.userData.curl as Curl | undefined));
    // Blend every bone on the vertex, as the GPU does, so a bent knee bakes as a smooth bend.
    v.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = wt.getComponent(i, k);
      if (w > 0) v.add(a.copy(o).applyMatrix4(mats[idx.getComponent(i, k)]!).multiplyScalar(w));
    }
    pos.setXYZ(i, v.x, v.y, v.z);
    if (nor) {
      o.fromBufferAttribute(nor, i);
      v.set(0, 0, 0);
      for (let k = 0; k < 4; k++) {
        const w = wt.getComponent(i, k);
        if (w > 0) v.add(a.copy(o).applyMatrix3(nmats[idx.getComponent(i, k)]!).multiplyScalar(w));
      }
      v.normalize();
      nor.setXYZ(i, v.x, v.y, v.z);
    }
  }
  return g;
}

export function bakeFigure(f: Figure, b: GeoBuilder, x: number, z: number, ry: number): void {
  const holder = new THREE.Group();
  holder.position.set(x, 0, z);
  holder.rotation.y = ry;
  holder.add(f.root);
  holder.updateMatrixWorld(true);
  f.root.traverse((o) => {
    const m = o as THREE.Mesh;
    // The shadow stand-in is never drawn; a baked figure casts with its own geometry.
    if (!m.isMesh || !m.visible || m === f.shadowStand || m === f.contact) return;
    if (m === f.body) {
      // The skin is stored in its rest pose: bake each part where its joint has it now.
      const g = posedBody(f.body);
      b.addBuilt(g, m.matrixWorld);
      g.dispose();
    } else if (m === f.face) {
      // Freeze the face as it is now: a plain copy with the shapes applied.
      const g = frozenFace(m);
      b.addBuilt(g, m.matrixWorld);
      g.dispose();
    } else {
      b.addBuilt(m.geometry, m.matrixWorld);
    }
  });
  f.dispose();
}

/**
 * A strip of cloth lying on a body: `path(q)` gives its centre line (x, y) for q in 0..1, `surf`
 * how far forward the body is at (x, y). The strip is `w` wide, its centre shifted `off` across
 * the line, and floats `lift` off the surface. Both faces are built, so it shows from either side.
 */
export function drapeRibbon(path: (q: number) => [number, number], surf: (x: number, y: number) => number, w: number, off: number, lift: number): THREE.BufferGeometry {
  const N = 18;
  const pos: number[] = [];
  const pt = (q: number, side: number): THREE.Vector3 => {
    const [x0, y0] = path(q);
    const [x1, y1] = path(Math.min(1, q + 0.01));
    const [x2, y2] = path(Math.max(0, q - 0.01));
    // Across the strip: perpendicular to its direction in the x-y plane.
    let dx = x1 - x2;
    let dy = y1 - y2;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const k = off + side * w * 0.5;
    const x = x0 - dy * k;
    const y = y0 + dx * k;
    return new THREE.Vector3(x, y, surf(x, y) + lift);
  };
  for (let i = 0; i < N; i++) {
    const a0 = pt(i / N, -1);
    const a1 = pt(i / N, 1);
    const b0 = pt((i + 1) / N, -1);
    const b1 = pt((i + 1) / N, 1);
    for (const v of [a0, b0, a1, a1, b0, b1, a0, a1, b0, a1, b1, b0]) pos.push(v.x, v.y, v.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
