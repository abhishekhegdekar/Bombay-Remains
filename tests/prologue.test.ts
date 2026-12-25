import { describe, expect, it } from 'vitest';
import { PROLOGUE_CAPTIONS, PROLOGUE_LEN, SET_X, SHOT_AT } from '../src/render3d/prologue';
import { cineBed } from '../src/audio/cineScore';
import { campaignNodes, OPENING_LINE } from '../src/data/campaign';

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

  it('runs on into the siren night: the city is dark at 2:40, it starts to rain, and Sion wakes at 2:47', () => {
    expect(PROLOGUE_CAPTIONS.some((c) => c.from >= SHOT_AT[5]! && c.text.includes('2:40'))).toBe(true);
    expect(cineBed('prologue', SHOT_AT[5]!).rain ?? 0).toBe(0);
    expect(cineBed('prologue', PROLOGUE_LEN - 0.1).rain).toBeCloseTo(cineBed('opening', 0).rain!);
    const first = campaignNodes(null)[0]!;
    expect(first.kind === 'scene' && first.cine).toBe('opening');
    expect(OPENING_LINE.text).toContain('2:47');
  });

  it('pays off later: Kavita names the ship at the camp', () => {
    for (const camp of ['north', 'south', 'coast'] as const) {
      const text = JSON.stringify(campaignNodes(camp));
      expect(text).toContain('A cargo ship came in that night');
    }
  });
});
