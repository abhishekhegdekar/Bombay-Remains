import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Birds, KEEP_OFF, type BirdKind } from '../src/render3d/birds';

/** The nearest any bird is drawn to the camera, over a minute of `view`. */
function nearest(kinds: BirdKind[], view: (c: THREE.PerspectiveCamera, t: number) => void): { near: number; seen: number } {
  const birds = new Birds();
  birds.set(kinds);
  const c = new THREE.PerspectiveCamera(40, 16 / 9, 0.3, 200);
  const at = birds.mesh.geometry.getAttribute('iPlace');
  let near = Infinity;
  let seen = 0;
  for (let i = 0; i < 1800; i++) {
    view(c, i / 30);
    c.updateMatrixWorld();
    birds.update(1 / 30, c);
    for (let k = 0; k < (birds.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount; k++) {
      if (at.getW(k) < 0.02 || at.getY(k) < -100) continue;
      seen++;
      near = Math.min(near, Math.hypot(at.getX(k) - c.position.x, at.getY(k) - c.position.y, at.getZ(k) - c.position.z));
    }
  }
  birds.dispose();
  return { near, seen };
}

describe('birds and the camera', () => {
  it('never lets a bird come close to the lens, whatever the view', () => {
    // Over Raj from above, walking on; behind his shoulder; a story scene looking a little down.
    const above = nearest(['crow', 'egret'], (c, t) => { c.position.set(0, 13, 9 - t * 2); c.lookAt(0, 0, -3 - t * 2); });
    const behind = nearest(['gull', 'kite'], (c, t) => { c.position.set(0.5, 1.9, 3 - t); c.lookAt(0, 1.5, -6 - t); });
    const scene = nearest(['parakeet', 'crow'], (c) => { c.position.set(1, 1.7, 4); c.lookAt(0, 0.6, 0); });
    for (const v of [above, behind, scene]) expect(v.near).toBeGreaterThan(KEEP_OFF);
    expect(behind.seen).toBeGreaterThan(0);
  });
});
