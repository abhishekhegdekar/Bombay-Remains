import { describe, expect, it } from 'vitest';
import { Toss } from '../src/systems/toss';

describe('knocked-flying obstacles', () => {
  it('fly up and aside, bounce a few times, then slide to rest upright on the road', () => {
    const t = new Toss(1, 22, 0.5);
    let top = 0;
    let hard = 0;
    for (let i = 0; i < 600 && !t.resting; i++) {
      if (t.step(1 / 60)) hard++;
      top = Math.max(top, t.y);
      expect(t.y).toBeGreaterThanOrEqual(0);
    }
    expect(t.resting).toBe(true);
    expect(top).toBeGreaterThan(0.3);
    expect(top).toBeLessThan(1.5);
    expect(hard).toBeGreaterThanOrEqual(1);
    expect(hard).toBeLessThanOrEqual(4);
    // Off to the side it was pushed, and ahead, but not far down the road.
    expect(t.x).toBeGreaterThan(1.5);
    expect(t.x).toBeLessThan(6);
    expect(t.z).toBeLessThan(-1);
    expect(t.z).toBeGreaterThan(-6);
    expect(Math.abs(t.roll % (Math.PI * 2))).toBeLessThan(0.02);
  });

  it('behaves the same whether frames are short or long', () => {
    const a = new Toss(-1, 18, 0.2);
    const b = new Toss(-1, 18, 0.2);
    for (let i = 0; i < 240; i++) a.step(1 / 120);
    for (let i = 0; i < 60; i++) b.step(1 / 30);
    expect(b.x).toBeCloseTo(a.x, 1);
    expect(b.z).toBeCloseTo(a.z, 1);
  });
});
