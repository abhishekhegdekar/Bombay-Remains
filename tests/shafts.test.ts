import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LightShafts, SHAFT_LIGHTS, lampShaft, shaftGeometry } from '../src/render3d/shafts';

describe('light shafts', () => {
  it('builds a frustum per shaft from its source down to its far ring', () => {
    const g = shaftGeometry([lampShaft(1, -4, 3.6, '#ffffff', 0, 2), lampShaft(-1, -9, 3.6, '#ffe2b0', 3, 2)]);
    const pos = g.getAttribute('position');
    const v = g.getAttribute('aV');
    const li = g.getAttribute('aLight');
    // 10 sides: 11 vertices a ring (the seam repeats), two rings a shaft.
    expect(pos.count).toBe(2 * 2 * 11);
    expect(g.getIndex()!.count).toBe(2 * 10 * 6);
    for (let i = 0; i < pos.count; i++) {
      const far = v.getX(i) === 1;
      expect(pos.getY(i)).toBeCloseTo(far ? 0.02 : 3.6, 5);
      const cx = i < 22 ? 1 : -1;
      const cz = i < 22 ? -4 : -9;
      const r = Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz);
      expect(r).toBeCloseTo(far ? 2 : 0.32, 4);
      expect(li.getX(i)).toBe(i < 22 ? 0 : 3);
    }
  });

  it('gives a window shaft flat sides along its two axes', () => {
    const g = shaftGeometry([{
      from: new THREE.Vector3(5, 1.6, -4), to: new THREE.Vector3(1, 1.6, -4),
      r0: [1, 0.5], r1: [2, 1], sides: 4, colour: '#ff0000', light: 4,
    }]);
    const pos = g.getAttribute('position');
    const xs = new Set<number>();
    for (let i = 0; i < 4; i++) {
      // Source corners sit on the window's rectangle: z = -4 ± 1, y = 1.6 ± 0.5.
      expect(Math.abs(Math.abs(pos.getZ(i) + 4) - 1)).toBeLessThan(1e-5);
      expect(Math.abs(Math.abs(pos.getY(i) - 1.6) - 0.5)).toBeLessThan(1e-5);
      xs.add(+pos.getX(i).toFixed(4));
    }
    expect([...xs]).toEqual([5]);
  });

  it('is one additive draw that writes no depth, and follows each light', () => {
    const s = new LightShafts([lampShaft(0, 0, 3, '#fff', 2)]);
    const m = s.mesh.material as THREE.ShaderMaterial;
    expect(m.blending).toBe(THREE.AdditiveBlending);
    expect(m.depthWrite).toBe(false);
    s.level(2, 0.25);
    s.level(SHAFT_LIGHTS, 9); // out of range: ignored
    expect(s.uniforms.uLevel.value[2]).toBe(0.25);
    expect(s.uniforms.uLevel.value.length).toBe(SHAFT_LIGHTS);
    s.dispose();
  });
});
