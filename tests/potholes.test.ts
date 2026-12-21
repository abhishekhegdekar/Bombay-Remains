import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { APRON, HOLE_MAX, PotholeDecals } from '../src/render3d/potholes';
import { pickupFade } from '../src/render3d/pickups';
import { ChaseCam } from '../src/render3d/views';

describe('pothole decals', () => {
  it('lays one decal per hole just over the road, with room for the crumbled apron, and caps the count', () => {
    const h = new PotholeDecals();
    h.begin();
    h.add(1.5, -20, 1.3, 1.0, 'small', 3);
    h.add(4.5, -30, 1.9, 1.6, 'puddle', 8);
    h.end();
    expect(h.count).toBe(2);
    expect(h.mesh.visible).toBe(true);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    h.mesh.getMatrixAt(0, m);
    m.decompose(p, q, s);
    expect(p.y).toBeGreaterThan(0);
    expect(p.y).toBeLessThan(0.05);
    expect(s.x).toBeCloseTo(1.3 * APRON, 5);
    expect(s.z).toBeCloseTo(1.0 * APRON, 5);
    const [hw, hh, seed, kind] = h.holeAt(1);
    expect(hw).toBeCloseTo(0.95, 5);
    expect(hh).toBeCloseTo(0.8, 5);
    expect(seed).toBeGreaterThan(0);
    expect(kind).toBe(2);
    h.begin();
    for (let i = 0; i < HOLE_MAX + 10; i++) h.add(0, -i, 1, 1, 'large', i);
    h.end();
    expect(h.count).toBe(HOLE_MAX);
    h.dispose();
  });

  it('hides itself with no holes on the road', () => {
    const h = new PotholeDecals();
    h.begin();
    h.end();
    expect(h.mesh.visible).toBe(false);
    h.dispose();
  });

  it('casts no shadow and draws before the coins', () => {
    const h = new PotholeDecals();
    expect(h.mesh.castShadow).toBe(false);
    expect(h.mesh.renderOrder).toBeLessThan(2);
    h.dispose();
  });
});

describe('see-through pickups', () => {
  it('makes the material blend and patches it once per program', () => {
    const f = pickupFade();
    const mat = new THREE.MeshLambertMaterial();
    f.apply(mat);
    expect(mat.transparent).toBe(true);
    const shader = { uniforms: {} as Record<string, unknown>, fragmentShader: '#include <common>\n#include <dithering_fragment>', vertexShader: '' };
    mat.onBeforeCompile(shader as never, null as never);
    expect(shader.fragmentShader).toContain('uniform float uLow');
    expect(shader.uniforms.uLow).toBe(f.uniforms.uLow);
  });
});

describe('chase camera', () => {
  it('sits high enough to see the road over the ride', () => {
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    ChaseCam.want({ x: 0, y: 0, z: 0, yaw: 0, speedK: 0, length: 4.5, height: 1.7 }, pos, look);
    // The sightline over the front of the roof (1.7 m up, 2.25 m ahead) meets the road within 12 m.
    const t = pos.y / (pos.y - 1.7);
    const hit = pos.z + (-2.25 - pos.z) * t;
    expect(hit).toBeGreaterThan(-12);
    expect(pos.y).toBeGreaterThan(3.5);
  });
});
