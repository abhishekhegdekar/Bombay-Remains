import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HAZARD_MAX, HazardMarks } from '../src/render3d/hazards';
import { ChaseCam } from '../src/render3d/views';

describe('pothole marks for the low views', () => {
  it('lays one stretched decal per hole, just over the road, and caps the count', () => {
    const h = new HazardMarks();
    h.uniforms.uOn.value = 1;
    h.begin();
    h.add(1.5, -20, 1.4, 1.05, 1.4, false, 3);
    h.add(4.5, -30, 2.1, 1.7, 1.4, true, 8);
    h.end();
    expect(h.count).toBe(2);
    expect(h.mesh.visible).toBe(true);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    h.mesh.getMatrixAt(0, m);
    m.decompose(p, q, s);
    expect(p.y).toBeGreaterThan(0.031); // over the pothole's own layers
    expect(p.y).toBeLessThan(0.06);
    expect(s.z / s.x).toBeCloseTo((1.05 * 1.4) / 1.4, 5); // longer along the road than the hole
    const c = new THREE.Color();
    h.mesh.getColorAt(1, c);
    expect(c.g).toBe(1); // a puddle's lip
    h.begin();
    for (let i = 0; i < HAZARD_MAX + 10; i++) h.add(0, -i, 1, 1, 1, false, i);
    h.end();
    expect(h.count).toBe(HAZARD_MAX);
    h.dispose();
  });

  it('is hidden in the top view', () => {
    const h = new HazardMarks();
    h.uniforms.uOn.value = 0;
    h.begin();
    h.add(0, -20, 1, 1, 1, false, 1);
    h.end();
    expect(h.mesh.visible).toBe(false);
    h.dispose();
  });

  it('the chase camera sits high enough to see the road over the ride', () => {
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
