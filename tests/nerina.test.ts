import { describe, expect, it } from 'vitest';
import { LAMP_AT } from '../src/audio/cineScore';
import { SLIP_SECS, slip } from '../src/render3d/nerina';

describe('the loose box on the Nerina', () => {
  it('lies still until it goes, then never stops or jumps, and is in the water before the shot ends', () => {
    expect(slip(-5)).toEqual(slip(0));
    let last = slip(0);
    for (let s = 0.02; s <= SLIP_SECS; s += 0.02) {
      const p = slip(s);
      const step = Math.hypot(p.y - last.y, p.z - last.z);
      expect(step, `at ${s.toFixed(2)} s`).toBeGreaterThan(0);
      expect(step, `at ${s.toFixed(2)} s`).toBeLessThan(0.25);
      expect(p.tip).toBeGreaterThanOrEqual(last.tip);
      last = p;
    }
    // Its lower end is under by then.
    expect(last.y - 2.95 * Math.sin(last.tip)).toBeLessThan(0.5);
    expect(LAMP_AT.slip + SLIP_SECS).toBeLessThan(LAMP_AT.rail + 0.2);
  });
});
