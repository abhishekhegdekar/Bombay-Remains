import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildAuto } from '../src/render3d/models';

/** Draw-call budgets: each mesh is a draw, and another in the shadow pass if it casts. */
describe('draw-call budgets', () => {
  const meshes = (g: THREE.Object3D): THREE.Mesh[] => {
    const out: THREE.Mesh[] = [];
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
    });
    return out;
  };

  it('the auto is merged to one mesh per material', () => {
    for (const g of [buildAuto(), buildAuto({ electric: true, roof: '#ecebe4' })]) {
      const m = meshes(g);
      expect(m.length).toBeLessThanOrEqual(20);
      expect(new Set(m.map((x) => x.material)).size).toBe(m.length);
    }
  });

  it('merging keeps the whole model', () => {
    const box = new THREE.Box3().setFromObject(buildAuto());
    const size = box.getSize(new THREE.Vector3());
    // About 1.4 m wide, 3 m long and 1.9 m tall, sitting on the road.
    expect(size.x).toBeGreaterThan(1.2);
    expect(size.z).toBeGreaterThan(2.4);
    expect(size.y).toBeGreaterThan(1.4);
    expect(box.min.y).toBeLessThan(0.05);
  });
});
