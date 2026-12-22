import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Butterflies, BUTTERFLIES } from '../src/render3d/butterflies';
import { Falls } from '../src/render3d/falls';
import { Heart, moodFor, moodUniforms, setMood } from '../src/render3d/mood';
import { registerAir } from '../src/render3d/air';

describe('mood', () => {
  it('is neutral dread and full wonder on a safe road', () => {
    expect(moodFor(0, true)).toEqual({ dread: 0, wonder: 1 });
  });

  it('dread only rises with danger, and wonder only falls', () => {
    let last = moodFor(0, true);
    for (let d = 0.05; d <= 1.001; d += 0.05) {
      const m = moodFor(d, true);
      expect(m.dread).toBeGreaterThanOrEqual(last.dread);
      expect(m.wonder).toBeLessThanOrEqual(last.wonder);
      last = m;
    }
    expect(last.dread).toBeCloseTo(1, 5);
    expect(last.wonder).toBe(0);
  });

  it('a lone walker far off does not drain the picture, and grim places never feel wonderful', () => {
    expect(moodFor(0.2, true).dread).toBe(0);
    expect(moodFor(0, false).wonder).toBe(0);
  });

  it('reaches every material through one shared array', () => {
    registerAir();
    setMood(0.5, 2);
    const a = moodUniforms().brMood!.value as Float32Array;
    expect([...a]).toEqual([0.5, 1]);
    expect((THREE.ShaderLib.lambert!.uniforms as Record<string, THREE.IUniform>).brMood!.value).toBe(a);
    setMood(0, 0);
  });

  it('the dark at the edges beats, stays in range, stops when safe, and holds still on request', () => {
    const h = new Heart();
    expect(h.step(0.016, 0)).toBe(0);
    const seen: number[] = [];
    for (let i = 0; i < 200; i++) seen.push(h.step(0.016, 1));
    expect(Math.max(...seen)).toBeLessThanOrEqual(1);
    expect(Math.min(...seen)).toBeGreaterThan(0.5);
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.1);
    const still = Array.from({ length: 50 }, () => h.step(0.016, 1, true));
    expect(new Set(still).size).toBe(1);
  });
});

describe('falls and butterflies', () => {
  it('a waterfall is one light mesh that starts at the lip and lands at the foot', () => {
    const f = new Falls({ sheets: [[0, 2]], height: 10, rainbow: true });
    const g = f.mesh.geometry;
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeCloseTo(10, 5);
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(0);
    expect(g.index!.count / 3).toBeLessThan(200);
    for (const v of g.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
    f.dispose();
  });

  it('butterflies hide at zero and never exceed the swarm', () => {
    const b = new Butterflies();
    expect(b.mesh.visible).toBe(false);
    b.setCount(999);
    expect(b.count).toBe(BUTTERFLIES);
    b.scatter([[1, 2], [3, 4]]);
    b.update(1, null);
    b.setCount(0);
    expect(b.mesh.visible).toBe(false);
    b.dispose();
  });
});
