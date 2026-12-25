import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Figure } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';
import { crouch, sneakArms } from '../src/render3d/sneak';
import { ShoulderCam } from '../src/render3d/views';

const mat = new THREE.MeshBasicMaterial();

function low(k: number, stride: number, phase: number): { hips: number; head: number; feet: Array<{ y: number; z: number }> } {
  const f = new Figure(LOOKS.raj, mat, mat);
  crouch(f, k, stride, phase);
  sneakArms(f, k, stride, phase, true);
  f.root.updateMatrixWorld(true);
  const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());
  return { hips: at(f.hips).y, head: at(f.head).y, feet: [f.footL, f.footR].map((o) => at(o)) };
}

describe('going low', () => {
  it('takes him well down, with a level head all through the step', () => {
    const up = low(0, 0, 0);
    const still = low(1, 0, 0);
    expect(up.head - still.head).toBeGreaterThan(0.3);
    const heads = Array.from({ length: 24 }, (_, i) => low(1, 1, (i / 24) * Math.PI * 2).head);
    expect(Math.max(...heads) - Math.min(...heads)).toBeLessThan(0.05);
  });

  it('keeps one foot or the other on the ground, and neither in it', () => {
    for (let i = 0; i < 24; i++) {
      const { feet } = low(1, 1, (i / 24) * Math.PI * 2);
      const ys = feet.map((f) => f.y);
      expect(Math.min(...ys)).toBeGreaterThan(0.04);
      expect(Math.min(...ys)).toBeLessThan(0.17);
    }
  });
});

describe('the camera over his shoulder', () => {
  it('tips up and down as far as it goes, stays out of the floor and under the ceiling', () => {
    const c = new ShoulderCam();
    const settle = (roof?: number): void => {
      for (let i = 0; i < 200; i++) c.update(1 / 60, 0, 0, () => false, roof);
    };
    c.turn(0, 9);
    expect(c.pitch).toBe(ShoulderCam.DOWN);
    settle(2.75);
    expect(c.pos.y).toBeLessThan(2.75);
    settle();
    const high = c.pos.y;
    c.turn(0, -9);
    expect(c.pitch).toBe(ShoulderCam.UP);
    settle();
    expect(c.pos.y).toBeGreaterThan(0.1);
    expect(c.pos.y).toBeLessThan(high);
    c.zoom(-20);
    expect(c.full).toBe(ShoulderCam.NEAR);
  });
});
