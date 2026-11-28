import { describe, expect, it } from 'vitest';
import { driveBeats, hoursUsed } from '../src/data/beats';
import { CAMP_ORDER, campaignNodes, CAMPS } from '../src/data/campaign';
import { parseSave } from '../src/storage/save';

describe('Route story', () => {
  it('gives every Story drive lines and a set piece', () => {
    for (const camp of CAMP_ORDER) {
      let pieces = 0;
      for (const n of CAMPS[camp].nodes) {
        if (n.kind !== 'drive') continue;
        const beats = driveBeats({ camp, place: n.place, theme: n.theme, time: n.time, crew: ['Anwar'], radio: true, seed: 4 });
        expect(beats.length, n.place).toBeGreaterThanOrEqual(2);
        for (const b of beats) {
          expect(b.at).toBeGreaterThan(0);
          expect(b.at).toBeLessThan(1);
          expect(b.lines.length).toBeGreaterThan(0);
        }
        if (beats.some((b) => b.fx)) pieces++;
        // Beats come in order.
        expect(beats.map((b) => b.at)).toEqual([...beats.map((b) => b.at)].sort((a, b) => a - b));
      }
      const drives = CAMPS[camp].nodes.filter((n) => n.kind === 'drive').length;
      expect(pieces, camp).toBe(drives);
    }
  });

  it('lets survivors speak once they ride along', () => {
    const b = driveBeats({ camp: 'north', place: 'Kasara Ghat', theme: 'ghat', time: 'day', crew: ['Dr Meera'], radio: false, seed: 2 });
    const lines = b.flatMap((x) => x.lines);
    expect(lines.some((l) => l.who === 'survivor' && l.name === 'Dr Meera')).toBe(true);
    expect(lines.some((l) => l.who === 'kavita')).toBe(false);
  });

  it('keeps the 72-hour clock running but not out', () => {
    for (const camp of CAMP_ORDER) {
      const used = hoursUsed(campaignNodes(camp) as Array<{ kind: string; km?: number }>);
      expect(used, camp).toBeGreaterThan(36);
      expect(used, camp).toBeLessThan(72);
    }
  });

  it('saves the names of the people you picked up', () => {
    const s = parseSave(JSON.stringify({ v: 6, campaign: { started: true, crew: ['Anwar', 7, 'Dr Meera'] } }));
    expect(s.campaign.crew).toEqual(['Anwar', 'Dr Meera']);
  });
});
