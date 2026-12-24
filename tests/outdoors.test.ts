import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BIRDS } from '../src/render3d/birds';
import { LITTER, LITTER_MOST } from '../src/render3d/breeze';
import { Outdoors, OUTSIDE, type Outside } from '../src/render3d/outdoors';

const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 400);
camera.position.set(0, 3, 10);
camera.lookAt(0, 2, 0);
camera.updateMatrixWorld();

const count = (m: THREE.Mesh): number => (m.geometry as THREE.InstancedBufferGeometry).instanceCount;

describe('the living air', () => {
  it('knows the leaves and the birds of every kind of place', () => {
    for (const [name, a] of Object.entries(OUTSIDE)) {
      expect(LITTER[a.litter], name).toBeDefined();
      for (const b of [...a.day, ...a.night]) expect(BIRDS[b], name).toBeDefined();
    }
  });

  it('costs two draws, with a bounded number of leaves', () => {
    const o = new Outdoors();
    let meshes = 0;
    o.root.traverse((m) => {
      if ((m as THREE.Mesh).isMesh) meshes++;
    });
    expect(meshes).toBe(2);
    for (const p of Object.keys(OUTSIDE) as Outside[]) {
      o.set(p);
      expect(count(o.breeze.mesh)).toBeLessThanOrEqual(LITTER_MOST);
      if (OUTSIDE[p].much) expect(count(o.breeze.mesh), p).toBeGreaterThan(20);
    }
    o.dispose();
  });

  it('keeps birds in when it rains, and shows nothing indoors', () => {
    const o = new Outdoors();
    o.set('temple', { yard: { x: 0, z: 0, r: 2, n: 6 } });
    expect(count(o.birds.mesh)).toBeGreaterThan(6);
    o.set('temple', { wet: true, yard: { x: 0, z: 0, r: 2, n: 6 } });
    o.update(1 / 60, camera);
    expect(o.birds.mesh.visible && count(o.birds.mesh) > 0).toBe(false);
    o.set(null);
    o.update(1 / 60, camera);
    expect(o.breeze.mesh.visible && count(o.breeze.mesh) > 0).toBe(false);
    o.dispose();
  });

  it('has the pigeons fly up when somebody walks in among them, and nobody ends up nowhere', () => {
    const o = new Outdoors();
    o.set('temple', { yard: { x: 0, z: 0, r: 1.5, n: 6 } });
    const place = o.birds.mesh.geometry.getAttribute('iPlace');
    const n = count(o.birds.mesh);
    const highest = (from: number): number => Math.max(...Array.from({ length: n - from }, (_, i) => place.getY(from + i)));
    for (let i = 0; i < 60; i++) o.update(1 / 60, camera, 0, []);
    const before = highest(n - 6);
    expect(before).toBeLessThan(0.6);
    for (let i = 0; i < 90; i++) o.update(1 / 60, camera, 0, [{ x: 0, z: 0 }]);
    expect(highest(n - 6)).toBeGreaterThan(before + 1);
    for (let i = 0; i < place.array.length; i++) expect(Number.isFinite(place.array[i]!)).toBe(true);
    o.dispose();
  });
});
