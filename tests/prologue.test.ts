import { describe, expect, it } from 'vitest';
import { PROLOGUE_CAPTIONS, PROLOGUE_LEN, SET_X, SHOT_AT } from '../src/render3d/prologue';
import { parseSave } from '../src/storage/save';
import { campaignNodes } from '../src/data/campaign';

describe('Three Days Before', () => {
  it('has six shots in order, each with a set far enough from every other to be hidden by fog', () => {
    expect(SHOT_AT).toHaveLength(6);
    expect(SET_X).toHaveLength(6);
    for (let i = 1; i < 6; i++) expect(SHOT_AT[i]!).toBeGreaterThan(SHOT_AT[i - 1]!);
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) expect(Math.abs(SET_X[i]! - SET_X[j]!)).toBeGreaterThanOrEqual(300);
    // The harbour shot spreads 400 m either way along the waterfront: clear of the others' sets.
    for (let i = 0; i < 6; i++) if (i !== 4) expect(Math.abs(SET_X[4]! - SET_X[i]!)).toBeGreaterThanOrEqual(900);
    expect(SHOT_AT[5]!).toBeLessThan(PROLOGUE_LEN);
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
