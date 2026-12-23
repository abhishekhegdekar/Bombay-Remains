import { describe, expect, it } from 'vitest';
import { bearing, footMarks, onBar, SPAN, turnTo, type Mark } from '../src/ui/compass';
import { FootWorld } from '../src/systems/foot';
import { campaignNodes, stopLevel } from '../src/data/campaign';

describe('compass', () => {
  it('reads north up the level and east to the right', () => {
    expect(bearing(0, 1)).toBeCloseTo(0);
    expect(bearing(1, 0)).toBeCloseTo(90);
    expect(bearing(0, -1)).toBeCloseTo(180);
    expect(bearing(-1, 0)).toBeCloseTo(270);
  });

  it('turns the short way round', () => {
    expect(turnTo(350, 10)).toBeCloseTo(20);
    expect(turnTo(10, 350)).toBeCloseTo(-20);
    expect(Math.abs(turnTo(0, 180))).toBeCloseTo(180);
  });

  it('puts what is ahead in the middle and holds the rest at the ends', () => {
    expect(onBar(0)).toEqual({ at: 0, side: 0 });
    expect(onBar(SPAN / 4).at).toBeCloseTo(0.25);
    expect(onBar(-SPAN / 4).at).toBeCloseTo(-0.25);
    expect(onBar(170).at).toBeLessThan(0.5);
    expect(onBar(170).side).toBe(1);
    expect(onBar(-170).side).toBe(-1);
    expect(onBar(5).side).toBe(0);
  });

  it('marks the goal of every stop on foot, and never more than it has room for', () => {
    const marks: Mark[] = [];
    for (const n of campaignNodes('north')) {
      if (n.kind !== 'foot') continue;
      const w = new FootWorld(5, stopLevel(n, 1, 0));
      footMarks(w, marks);
      expect(marks.filter((m) => m.kind === 'goal' || m.kind === 'exit'), n.place).toHaveLength(1);
      expect(marks.length, n.place).toBeLessThanOrEqual(8);
      for (const m of marks) expect(Number.isFinite(m.dx) && Number.isFinite(m.dy), n.place).toBe(true);
    }
  });
});
