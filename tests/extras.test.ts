import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { MAPS } from '../src/data/maps';
import { RIDE_PAINTS, VEHICLES } from '../src/data/vehicles';
import { HUNT_WORDS, SECRETS, huntNext, huntWord } from '../src/systems/freeRun';
import { laneCenter } from '../src/systems/collision';
import { FREE_RULES, World } from '../src/systems/world';

describe('word hunt', () => {
  it('gives the same word all day and walks through its letters', () => {
    const w = huntWord('2026-11-29');
    expect(HUNT_WORDS).toContain(w);
    expect(huntWord('2026-11-29')).toBe(w);
    expect(huntNext(w, 0)).toBe(w[0]);
    expect(huntNext(w, w.length)).toBeNull();
  });

  it('hides the letter on the road once a run, and picking it up says so', () => {
    const m = MAPS.mumbai;
    const w = new World(VEHICLES.auto, 3, m.laneCount, m.mix);
    w.configure(VEHICLES.auto, m.laneCount, m.mix, { ...FREE_RULES, letter: 'Q' });
    w.reset(3);
    let got: string | null = null;
    let placed = 0;
    for (let i = 0; i < 60 * 120 && !got; i++) {
      w.invuln = 99;
      const c = w.coins.find((k) => k.active && k.letter);
      if (c) {
        placed = 1;
        // Steer into its lane.
        const lane = Math.round((c.x - laneCenter(0)) / (laneCenter(1) - laneCenter(0)));
        if (lane !== w.targetLane) w.steer(lane < w.targetLane ? -1 : 1);
      }
      w.update(STEP);
      got = w.events.letter;
      w.clearEvents();
    }
    expect(placed).toBe(1);
    expect(got).toBe('Q');
    expect(w.coins.some((k) => k.active && k.letter)).toBe(false);
  });
});

describe('secrets', () => {
  it('each secret gives a paint that is never for sale', () => {
    for (const s of SECRETS) {
      const p = RIDE_PAINTS.find((x) => x.id === s.paint);
      expect(p, s.id).toBeDefined();
      expect(p!.price).toBeLessThan(0);
    }
  });

  it('a ×10 chain finds the close-shave secret; an ordinary run finds none', () => {
    const base = { bestCombo: 3, fares: 0, cleanDist: 400, dist: 900, abilities: 1, kills: 0 };
    expect(SECRETS.filter((s) => s.test(base))).toEqual([]);
    expect(SECRETS.find((s) => s.test({ ...base, bestCombo: 10 }))?.id).toBe('shave');
    expect(SECRETS.filter((s) => s.test({ ...base, kills: 60 })).map((s) => s.id)).toEqual(['reaper']);
  });
});
