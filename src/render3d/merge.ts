import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Merges a group's static parts into one mesh per material, so a model built from dozens of
 * small pieces costs a few draw calls (and as few shadow draws) instead of one per piece.
 * Only direct mesh children with no children of their own are merged; anything else is kept.
 */
export function mergeByMaterial(g: THREE.Group): THREE.Group {
  const byMat = new Map<THREE.Material, THREE.Mesh[]>();
  for (const o of g.children) {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.children.length || Array.isArray(m.material)) continue;
    const list = byMat.get(m.material) ?? [];
    list.push(m);
    byMat.set(m.material, list);
  }
  for (const [mat, parts] of byMat) {
    if (parts.length < 2) continue;
    const geos = parts.map((p) => {
      p.updateMatrix();
      const src = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
      for (const k of Object.keys(src.attributes)) if (k !== 'position' && k !== 'normal') src.deleteAttribute(k);
      src.clearGroups();
      return src.applyMatrix4(p.matrix);
    });
    const merged = mergeGeometries(geos, false);
    for (const x of geos) x.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = parts.some((p) => p.castShadow);
    mesh.receiveShadow = parts.some((p) => p.receiveShadow);
    for (const p of parts) g.remove(p);
    g.add(mesh);
  }
  return g;
}
