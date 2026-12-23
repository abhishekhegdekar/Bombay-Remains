import { describe, expect, it } from 'vitest';
import { CAMPS, CAMP_ORDER } from '../src/data/campaign';
import { driveBeats, routeSights } from '../src/data/beats';
import { SIGHT_BLOCKS } from '../src/render3d/sights';

describe('real places on the routes', () => {
  const drives = CAMP_ORDER.flatMap((camp) => CAMPS[camp].nodes.filter((n) => n.kind === 'drive').map((n) => ({ camp, place: n.place, theme: (n as { theme: 'city' }).theme })));

  it('every route sight is on a drive that exists', () => {
    const named = ['north:Sion to Thane', 'north:Kasara Ghat', 'south:Sion to Vashi', 'coast:Sion to Panvel', 'south:Panvel to Khalapur', 'coast:Pen to Mahad', 'coast:Sawantwadi to Siolim', 'coast:Siolim to Margao', 'coast:Margao to Karwar'];
    for (const key of named) {
      const [camp, place] = key.split(':') as ['north', string];
      expect(drives.some((d) => d.camp === camp && d.place === place), key).toBe(true);
      expect(routeSights(camp, place).length, key).toBeGreaterThan(0);
    }
  });

  it('sights on one drive do not overlap and stay inside the drive', () => {
    for (const d of drives) {
      const list = routeSights(d.camp, d.place);
      for (const s of list) {
        expect(s.at).toBeGreaterThan(0.05);
        expect(s.at).toBeLessThan(0.9);
        expect(SIGHT_BLOCKS[s.kind]).toBeGreaterThan(0);
      }
      for (let i = 1; i < list.length; i++) expect(list[i]!.at).toBeGreaterThan(list[i - 1]!.at + 0.05);
    }
  });

  it('what is said at a sight is in the drive beats', () => {
    const beats = driveBeats({ camp: 'south', place: 'Sion to Vashi', theme: 'city', time: 'night', crew: [], radio: true, seed: 3 });
    expect(beats.some((b) => b.lines.some((l) => l.text.startsWith('Vashi bridge')))).toBe(true);
    for (let i = 1; i < beats.length; i++) expect(beats[i]!.at).toBeGreaterThanOrEqual(beats[i - 1]!.at);
  });
});
