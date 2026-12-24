import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GeoBuilder } from '../src/render3d/geo';
import { tiersOf } from '../src/render3d/farShape';
import { weld } from '../src/render3d/weld';

const street = (): THREE.BufferGeometry => {
  const b = new GeoBuilder();
  b.box(1, 2, 3, 0, 1, 0, '#c08040');
  b.ellipsoid(1, 1, 1, 4, 1, 0, '#40c080');
  b.closeOnly = true;
  b.box(0.03, 1, 0.03, 2, 1, 0, '#101010');
  b.closeOnly = false;
  return b.build(true);
};

describe('weld', () => {
  it('draws the same corners in the same order, holding far fewer', () => {
    const before = street();
    const after = weld(street());
    const n = before.attributes.position!.count;
    expect(after.index!.count).toBe(n);
    expect(after.attributes.position!.count).toBeLessThan(n * 0.6);
    for (const [name, a] of Object.entries(before.attributes)) {
      const w = after.attributes[name]!;
      for (let i = 0; i < n; i++) for (let k = 0; k < a.itemSize; k++) expect(w.getComponent(after.index!.getX(i), k)).toBe(a.getComponent(i, k));
    }
    expect(tiersOf(after)).toEqual(tiersOf(before));
  });

  it('leaves empty and already joined shapes alone', () => {
    const empty = new THREE.BufferGeometry();
    expect(weld(empty).index).toBeNull();
    const box = new THREE.BoxGeometry(1, 1, 1);
    const ix = box.index;
    expect(weld(box).index).toBe(ix);
  });
});
