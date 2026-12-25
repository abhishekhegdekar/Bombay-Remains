import { describe, expect, it } from 'vitest';
import { firstFree, type Box } from '../src/ui/topLane';

const box = (left: number, top: number, w: number, h: number): Box => ({ left, right: left + w, top, bottom: top + h });

describe('the top of the screen', () => {
  // The numbers, the goal and the bars of a phone held sideways and of one held upright.
  const screens = {
    wide: { mid: 400, taken: [box(8, 8, 110, 88), box(58, 104, 240, 60), box(520, 12, 270, 44)] },
    upright: { mid: 195, taken: [box(8, 52, 90, 76), box(56, 145, 206, 76), box(188, 58, 190, 86)] },
  };
  it('gives everything that comes and goes a place of its own', () => {
    for (const [name, { mid, taken }] of Object.entries(screens)) {
      const all = [...taken];
      for (const [w, h] of [[300, 46], [300, 60], [340, 90], [340, 60], [220, 56]] as const) {
        const top = firstFree(all, mid, w, h, 8);
        const b = box(mid - w / 2, top, w, h);
        for (const o of all) {
          const apart = b.right <= o.left || b.left >= o.right || b.bottom <= o.top || b.top >= o.bottom;
          expect(apart, `${name}: ${w} by ${h} at ${top}`).toBe(true);
        }
        all.push(b);
      }
    }
  });
  it('uses the room between two things when it fits there', () => {
    expect(firstFree([box(0, 0, 100, 40), box(300, 0, 100, 40)], 200, 120, 30, 5)).toBe(5);
    expect(firstFree([box(100, 80, 200, 40)], 200, 120, 30, 5)).toBe(5);
    expect(firstFree([box(100, 30, 200, 40)], 200, 120, 30, 5)).toBe(78);
  });
});
