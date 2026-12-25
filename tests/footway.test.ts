import { describe, expect, it } from 'vitest';
import { FOOTPATH_W, groundBeside, KERB_W, VERGE_H, vergeOf } from '../src/render3d/footway';

describe('the ground beside the road', () => {
  it('is flat on the road, higher on the footpath, and never lower than it before the walls', () => {
    const half = 4.5;
    for (const s of [-1, 1]) {
      expect(groundBeside('footpath', half, s * (half - 1))).toBe(0);
      for (let x = half; x < half + KERB_W + FOOTPATH_W; x += 0.05) expect(groundBeside('footpath', half, s * x)).toBeGreaterThanOrEqual(VERGE_H.footpath - 1e-9);
      expect(groundBeside('footpath', half, s * (half + 1.5))).toBe(VERGE_H.footpath);
    }
  });

  it('knows a town, a country road and a bridge apart', () => {
    expect(vergeOf('city')).toBe('footpath');
    expect(vergeOf('ghat')).toBe('shoulder');
    expect(vergeOf('city', true)).toBe('footway');
  });
});
