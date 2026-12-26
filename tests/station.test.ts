import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Rng } from '../src/core/rng';
import { buildStation, PLATFORM, RUN_LANES } from '../src/render3d/station';

describe('the station of the opening film', () => {
  it('leaves every running lane clear, from the ankles to over the head', () => {
    const { solid, glow } = buildStation(new Rng(3301));
    const lanes = [...RUN_LANES.people.map((x) => x), ...RUN_LANES.dead.map((x) => x)];
    const hit = new Set<string>();
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const b of [solid, glow]) {
      const g = b.build();
      const [p, ix] = [g.getAttribute('position'), g.index];
      const n = ix ? ix.count : p.count;
      for (let i = 0; i < n; i += 3) {
        v.forEach((q, k) => q.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k));
        const box = new THREE.Box3().setFromPoints(v);
        if (box.max.y < PLATFORM.top + 0.1 || box.min.y > PLATFORM.top + 1.95 || box.max.z < -60 || box.min.z > 12) continue;
        for (const x of lanes) if (box.min.x < x + 0.3 && box.max.x > x - 0.3) hit.add(`${x} at ${box.min.x.toFixed(2)}, ${box.min.y.toFixed(2)}, ${box.min.z.toFixed(1)}`);
      }
      g.dispose();
    }
    expect([...hit]).toEqual([]);
  });
});
