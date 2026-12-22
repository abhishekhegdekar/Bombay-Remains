import { describe, expect, it } from 'vitest';
import { buildShowroom, ROOM, TABLE_R } from '../src/render3d/showroom';
import { findFights } from '../tools/zfight';

describe('garage showroom', () => {
  it('has no flickering overlaps big enough to see', () => {
    const g = buildShowroom();
    const fights = findFights([
      { name: 'main', geo: g.main },
      { name: 'table', geo: g.table },
      { name: 'glow', geo: g.glow },
      { name: 'floor', geo: g.floor },
    ]).filter((f) => f.normal[1] > -0.5 && f.area >= 0.08);
    expect(fights.map((f) => `${f.a}/${f.b} n=${f.normal} at=${f.at} area=${f.area.toFixed(3)}`)).toEqual([]);
  });

  it('keeps the turntable clear for the ride, and everything inside the room', () => {
    const g = buildShowroom();
    const pos = g.main.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      expect(Math.abs(x)).toBeLessThanOrEqual(ROOM + 0.01);
      expect(Math.abs(z)).toBeLessThanOrEqual(ROOM + 0.01);
      // Nothing of the room stands up on the turntable where the ride is shown (the hanging lamp is overhead).
      if (Math.hypot(x, z) < TABLE_R + 0.1 && y > 0.05) expect(y).toBeGreaterThan(3.5);
    }
  });

  it('leaves the way from the camera to the ride clear, on a wide screen and a tall one', () => {
    const pos = buildShowroom().main.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      if (z > 1 && Math.abs(x) < 3.5 && y > 0.1) expect(y).toBeGreaterThan(3.5);
    }
  });

  it('is small: a few tens of thousands of triangles', () => {
    const g = buildShowroom();
    const tris = (g.main.getAttribute('position').count + g.table.getAttribute('position').count) / 3;
    expect(tris).toBeLessThan(45000);
  });
});
