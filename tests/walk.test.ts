import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LOOKS } from '../src/render3d/familyLooks';
import { Figure } from '../src/render3d/rig';

/** Ankles through one cycle of steps: how high the lower one is, and how far the two get apart. */
function steps(who: 'raj' | 'tanvi' | 'lara', stride: number, run: number): { low: number; high: number; apart: number; rest: number } {
  const f = new Figure(LOOKS[who]!, new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial());
  const at = (phase: number, s: number, r: number): [THREE.Vector3, THREE.Vector3] => {
    f.pose({ phase, stride: s, run: r, time: phase * 0.1 });
    f.root.updateMatrixWorld(true);
    return [f.footL.getWorldPosition(new THREE.Vector3()), f.footR.getWorldPosition(new THREE.Vector3())];
  };
  const [l0, r0] = at(0, 0, 0);
  const out = { low: Infinity, high: -Infinity, apart: 0, rest: Math.min(l0.y, r0.y) };
  for (let i = 0; i < 24; i++) {
    const [l, r] = at((i / 24) * Math.PI * 2, stride, run);
    out.low = Math.min(out.low, l.y, r.y);
    out.high = Math.max(out.high, Math.min(l.y, r.y));
    out.apart = Math.max(out.apart, Math.abs(l.z - r.z));
  }
  f.dispose();
  return out;
}

describe('walking and running', () => {
  it.each(['raj', 'tanvi', 'lara'] as const)('%s keeps a foot on the ground at a walk, and hardly leaves it at a run', (who) => {
    for (const stride of [0.4, 0.7, 1]) {
      // (The heel comes up before the other foot is down, so an ankle rises a little.)
      const w = steps(who, stride, 0);
      expect(w.high - w.rest).toBeLessThan(0.06);
      expect(w.rest - w.low).toBeLessThan(0.03);
    }
    const r = steps(who, 1, 1);
    expect(r.high - r.rest).toBeLessThan(0.13);
    expect(r.rest - r.low).toBeLessThan(0.03);
    expect(r.apart).toBeLessThan(1.35);
  });
});
