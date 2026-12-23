import { describe, expect, it } from 'vitest';
import { Sling, SLING } from '../src/systems/sling';

const idle = { swinging: false, near: 99, busy: false };
const run = (s: Sling, secs: number, w: typeof idle): void => {
  for (let t = 0; t < secs; t += 1 / 60) s.step(1 / 60, w);
};

describe('the weapon on his back', () => {
  it('goes there after a while unused, and not before', () => {
    const s = new Sling();
    s.reset(99);
    run(s, 1, { ...idle, swinging: true });
    run(s, SLING.after - 0.5, idle);
    expect(s.onBack).toBe(false);
    run(s, 0.5 + SLING.away + 0.2, idle);
    expect(s.onBack).toBe(true);
    expect(s.k).toBe(1);
  });

  it('is in his hand again at once for a swing, or when one of them comes near', () => {
    for (const w of [{ ...idle, swinging: true }, { ...idle, near: SLING.wary - 1 }]) {
      const s = new Sling();
      s.reset(99);
      run(s, 20, idle);
      expect(s.k).toBe(1);
      run(s, SLING.draw + 0.05, w);
      expect(s.k).toBe(0);
    }
  });

  it('stays in his hand with the option off, and comes back if it is turned off later', () => {
    const s = new Sling();
    s.reset(99);
    run(s, 20, idle);
    s.on = false;
    run(s, 2, idle);
    expect(s.k).toBe(0);
    run(s, 30, idle);
    expect(s.k).toBe(0);
  });
});
