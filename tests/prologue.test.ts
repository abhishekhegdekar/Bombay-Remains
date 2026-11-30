import { describe, expect, it } from 'vitest';
import { PROLOGUE_CAPTIONS, PROLOGUE_LEN, SET_X, SHOT_AT } from '../src/render3d/prologue';
import { parseSave } from '../src/storage/save';
import { campaignNodes } from '../src/data/campaign';

describe('Three Days Before', () => {
  it('has five shots in order, each with a set far enough from the next to be hidden by fog', () => {
    expect(SHOT_AT).toHaveLength(5);
    expect(SET_X).toHaveLength(5);
    for (let i = 1; i < 5; i++) {
      expect(SHOT_AT[i]!).toBeGreaterThan(SHOT_AT[i - 1]!);
      expect(SET_X[i]! - SET_X[i - 1]!).toBeGreaterThanOrEqual(300);
    }
    expect(SHOT_AT[4]!).toBeLessThan(PROLOGUE_LEN);
  });

  it('shows captions one at a time, in order, long enough to read, and inside the scene', () => {
    let last = 0;
    for (const c of PROLOGUE_CAPTIONS) {
      expect(c.from).toBeGreaterThanOrEqual(last);
      expect(c.to).toBeLessThanOrEqual(PROLOGUE_LEN);
      // About 15 characters a second at most.
      expect(c.to - c.from).toBeGreaterThanOrEqual(Math.min(3.5, c.text.length / 15));
      last = c.to;
    }
    expect(PROLOGUE_CAPTIONS[0]!.text).toBe('Three days before');
  });

  it('remembers that it was seen, and a new save has not seen it', () => {
    const fresh = parseSave(null);
    expect(fresh.prologueSeen).toBe(false);
    const seen = parseSave(JSON.stringify({ ...fresh, prologueSeen: true }));
    expect(seen.prologueSeen).toBe(true);
  });

  it('pays off later: Kavita names the ship at the camp', () => {
    for (const camp of ['north', 'south', 'coast'] as const) {
      const text = JSON.stringify(campaignNodes(camp));
      expect(text).toContain('A cargo ship came in that night');
    }
  });
});
