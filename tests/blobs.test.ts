import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BlobLayer, blobStrength } from '../src/render3d/blobs';
import { Dog } from '../src/render3d/dogRig';
import { Figure } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';
import { zombieLook } from '../src/render3d/zombieRig';

describe('contact shadows', () => {
  it('one instanced draw holds every patch, and stops when full', () => {
    const b = new BlobLayer(3);
    b.begin();
    expect(b.add(0, 0.03, 0, 1, 1, 0.6)).toBe(true);
    b.add(1, 0.03, -2, 1, 1.5, 0.6, 0.4);
    b.add(2, 0.03, -4, 1, 1, 0.6);
    expect(b.add(3, 0.03, -6, 1, 1, 0.6)).toBe(false);
    b.end();
    expect(b.mesh.count).toBe(3);
    expect(b.mesh.visible).toBe(true);
    const m = new THREE.Matrix4();
    b.mesh.getMatrixAt(1, m);
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    expect(p.x).toBe(1);
    expect(p.y).toBeCloseTo(0.03, 5);
    expect(p.z).toBe(-2);
    // An empty frame draws nothing.
    b.begin();
    b.end();
    expect(b.mesh.visible).toBe(false);
    b.dispose();
  });

  it('a patch fades as a body leaves the ground, and is lighter under a shadow map', () => {
    expect(blobStrength(false)).toBeGreaterThan(blobStrength(true));
    expect(blobStrength(false, 0.6)).toBeLessThan(blobStrength(false));
    expect(blobStrength(false, 2)).toBe(0);
  });

  it('the living and Sheru carry a patch on every quality; zombies use the shared layer', () => {
    const mat = new THREE.MeshLambertMaterial();
    expect(new Figure(LOOKS.lara, mat).contact).not.toBeNull();
    expect(new Figure(zombieLook('walker', 1), mat).contact).toBeNull();
    const dog = new Dog(mat);
    let patch = false;
    dog.root.traverse((o) => { if (o.name === 'contact-shadow') patch = true; });
    expect(patch).toBe(true);
  });
});
