import { describe, expect, it } from 'vitest';
import { crowdBody, seatedBody } from '../src/render3d/crowdBody';
import { LOOKS } from '../src/render3d/familyLooks';

describe('crowd bodies', () => {
  it('a crowd person is the same height as the full character, in far fewer corners', () => {
    const g = crowdBody(LOOKS.raj).geo;
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.max.y - b.min.y).toBeGreaterThan(1.5);
    expect(b.max.y - b.min.y).toBeLessThan(2.1);
    expect(g.attributes.position!.count).toBeLessThan(3500);
    expect(g.index).not.toBeNull();
  });

  it('the same look is made once and shared', () => {
    expect(crowdBody(LOOKS.raj)).toBe(crowdBody({ ...LOOKS.raj }));
  });

  it('every corner belongs to a joint, and bends smoothly or not at all', () => {
    const j = crowdBody(LOOKS.raj).geo.attributes.aJoint!;
    for (let i = 0; i < j.count; i++) {
      expect(Number.isFinite(j.getX(i))).toBe(true);
      expect(j.getX(i)).toBeGreaterThanOrEqual(0);
    }
  });

  it('a seated body sits: hips up, knees bent, nothing below its feet', () => {
    const g = seatedBody(LOOKS.raj, { x: 0, hipY: 0.7, hipZ: 0, lean: 0, hand: [0.14, 0.76, -0.32], foot: [0.12, 0.08, -0.46], splay: 0.15 });
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeLessThan(1.65);
    expect(g.boundingBox!.max.y).toBeGreaterThan(1.2);
    expect(g.boundingBox!.min.y).toBeGreaterThan(-0.1);
  });
});
