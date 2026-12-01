import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HaloLayer, SkyDome, skyFor } from '../src/render3d/atmosphere';

describe('HaloLayer', () => {
  it('builds nothing when nothing glows', () => {
    const h = new HaloLayer();
    expect(h.build()).toBeNull();
    expect(h.mesh).toBeNull();
  });

  it('puts every halo in one instanced draw and frees it on dispose', () => {
    const h = new HaloLayer();
    h.add(0, 1, 2, 1.5, '#ff9a4a', 1);
    h.add(3, 4, 5, 0.75, 0xffffff);
    expect(h.count).toBe(2);
    const m = h.build(0.5)!;
    const g = m.geometry as THREE.InstancedBufferGeometry;
    expect(g.instanceCount).toBe(2);
    expect(Array.from(g.getAttribute('aHalo').array as Float32Array)).toEqual([0, 1, 2, 1.5, 3, 4, 5, 0.75]);
    expect(Array.from(g.getAttribute('aFlicker').array as Float32Array)).toEqual([1, 0]);
    const mat = m.material as THREE.ShaderMaterial;
    expect(mat.blending).toBe(THREE.AdditiveBlending);
    expect(mat.depthWrite).toBe(false);
    expect(mat.uniforms.uStrength!.value).toBe(0.5);
    h.update(3);
    expect(mat.uniforms.uTime!.value).toBe(3);
    let freed = 0;
    g.addEventListener('dispose', () => freed++);
    mat.addEventListener('dispose', () => freed++);
    h.dispose();
    expect(freed).toBe(2);
    expect(h.count).toBe(0);
    expect(h.mesh).toBeNull();
  });
});

describe('sky', () => {
  it('keeps the horizon equal to the fog colour at every time of day', () => {
    for (const t of ['night', 'dawn', 'day', 'dusk'] as const) {
      const look = skyFor(t, '#336699');
      expect(new THREE.Color(look.horizon).getHexString()).toBe('336699');
      expect(look.sunDir.y).toBeGreaterThan(0);
    }
  });

  it('shows stars only at night and shafts mostly at dawn and dusk', () => {
    expect(skyFor('night', '#000').night).toBe(1);
    expect(skyFor('day', '#000').night).toBe(0);
    expect(skyFor('dawn', '#000').rays).toBeGreaterThan(skyFor('day', '#000').rays);
    expect(skyFor('dusk', '#000').rays).toBeGreaterThan(skyFor('night', '#000').rays);
  });

  it('follows the camera and never writes depth', () => {
    const sky = new SkyDome(skyFor('dusk', '#74506a'));
    const mat = sky.mesh.material as THREE.ShaderMaterial;
    expect(mat.depthWrite).toBe(false);
    expect(sky.mesh.frustumCulled).toBe(false);
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(4, 5, 6);
    sky.update(cam, 2);
    expect(sky.mesh.position.toArray()).toEqual([4, 5, 6]);
    expect(mat.uniforms.uTime!.value).toBe(2);
    expect((mat.uniforms.uSunDir!.value as THREE.Vector3).length()).toBeCloseTo(1, 5);
    sky.dispose();
  });
});
