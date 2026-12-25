import { describe, expect, it } from 'vitest';
import { CAMP_ORDER, CAMPS, type CampId, type Line } from '../src/data/campaign';
import { TELLING } from '../src/data/retell';

/** Every spoken line in a part of the story, wherever it is kept. */
function lines(part: unknown): Line[] {
  if (Array.isArray(part)) return part.flatMap(lines);
  if (!part || typeof part !== 'object') return [];
  const own = 'who' in part && 'text' in part && typeof part.text === 'string' ? [part as Line] : [];
  return [...own, ...Object.values(part).flatMap(lines)];
}
const texts = (camp: CampId): string[] => lines(CAMPS[camp].nodes).map((l) => l.text);

describe('the three roads', () => {
  it('each tell the story in their own words', () => {
    for (const camp of CAMP_ORDER) {
      const others = new Set(CAMP_ORDER.filter((c) => c !== camp).flatMap(texts));
      const mine = texts(camp);
      const same = mine.filter((t) => others.has(t));
      // What the papers say, and who comes to the fence, is the same wherever you came from.
      expect(same.length / mine.length, `${camp}: ${same.slice(0, 5).join(' / ')}`).toBeLessThan(0.1);
    }
  });

  it('have no line in the table that is said nowhere, and none said twice on one road', () => {
    for (const road of ['south', 'coast'] as const) {
      const said = new Set(texts(road));
      const north = new Set(texts('north'));
      for (const [from, to] of TELLING[road]) {
        expect(said.has(to), `${road}: nobody says "${to}" for "${from}"`).toBe(true);
        expect(north.has(to), to).toBe(false);
      }
      const told = [...TELLING[road].values()];
      expect(new Set(told).size).toBe(told.length);
    }
  });

  it('take about as long as each other to read', () => {
    for (const road of ['south', 'coast'] as const) for (const [from, to] of TELLING[road]) {
      expect(to.length, to).toBeLessThan(from.length * 1.8 + 60);
      expect(to.length, to).toBeLessThanOrEqual(215);
    }
  });
});

describe('names in the story', () => {
  it('are written one way', () => {
    for (const camp of CAMP_ORDER) for (const t of texts(camp)) {
      expect(t).not.toMatch(/Dr\. |Hold four|["']/);
    }
  });
});
