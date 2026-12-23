import { describe, expect, it } from 'vitest';
import { CAMP_ORDER, campaignNodes, CAMPS } from '../src/data/campaign';
import { driveGoal, whatToDo } from '../src/ui/goal';

describe('what a goal comes down to', () => {
  it('is its last sentence, or two when that is one word', () => {
    expect(whatToDo('Lamps are lit in the wrestling hall. Get inside.')).toBe('Get inside.');
    expect(whatToDo('Walk the length of the train to the last coach. Softly.')).toBe('Walk the length of the train to the last coach. Softly.');
    expect(whatToDo('Wait. Find Dr. Meera’s bag.')).toBe('Find Dr. Meera’s bag.');
    expect(whatToDo('Find the keys')).toBe('Find the keys');
  });

  it('is short enough to read at a glance, for every step in the story', () => {
    const goals = new Set(CAMP_ORDER.flatMap((c) => campaignNodes(c).flatMap((n) => (n.kind === 'foot' ? (n.level.tasks ?? []).map((s) => s.goal) : []))));
    expect(goals.size).toBeGreaterThan(60);
    const all = [...goals].map(whatToDo);
    for (const g of all) expect(g.length, g).toBeLessThanOrEqual(90);
    for (const g of all) expect(g.split(' ').length, g).toBeGreaterThan(1);

  });
});

describe('the goal of a drive', () => {
  it('reads as a sentence on every road, and the last night has its own', () => {
    expect(driveGoal('Thane to Bhiwandi')).toMatch(/^Drive from Thane to Bhiwandi\./);
    expect(driveGoal('Kasara Ghat')).toMatch(/^Get over Kasara Ghat\./);
    for (const camp of CAMP_ORDER) for (const n of CAMPS[camp].nodes) {
      if (n.kind !== 'drive') continue;
      const goal = n.goal ?? driveGoal(n.place);
      expect(goal.length, goal).toBeLessThan(112);
      expect(!!n.alone, n.place).toBe(!!n.goal);
    }
  });
});
