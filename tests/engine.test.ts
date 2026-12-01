import { describe, expect, it } from 'vitest';
import { ENGINES, engineAt, roadAt } from '../src/audio/engine';
import { VEHICLES } from '../src/data/vehicles';

describe('engine voices', () => {
  it('gives every ride a voice', () => {
    for (const id of Object.keys(VEHICLES)) expect(ENGINES[id], id).toBeDefined();
  });

  it('revs up from idle to top', () => {
    for (const [id, v] of Object.entries(ENGINES)) {
      const lo = engineAt(v, 0);
      const hi = engineAt(v, 1);
      expect(hi.note, id).toBeGreaterThan(lo.note);
      expect(hi.lp, id).toBeGreaterThan(lo.lp);
      expect(hi.pulse, id).toBeGreaterThanOrEqual(lo.pulse);
      expect(engineAt(v, 2).note).toBe(hi.note);
      expect(engineAt(v, -1).note).toBe(lo.note);
    }
  });

  it('keeps diesels low and clattering, two-wheelers high, the electric quiet', () => {
    expect(ENGINES.rig!.idle).toBeLessThan(ENGINES.sportsbike!.idle);
    for (const id of ['suv', 'van', 'rig']) expect(ENGINES[id]!.clatter, id).toBeGreaterThan(0);
    for (const id of ['auto', 'scooter', 'hatch', 'sportsbike']) expect(ENGINES[id]!.clatter, id).toBe(0);
    for (const [id, v] of Object.entries(ENGINES)) if (id !== 'eauto') expect(ENGINES.eauto!.level, id).toBeLessThan(v.level);
  });

  it('tyre roar grows with speed and hisses higher in the wet', () => {
    expect(roadAt(0, false).level).toBe(0);
    expect(roadAt(1, false).level).toBeGreaterThan(roadAt(0.3, false).level);
    expect(roadAt(0.5, true).level).toBeGreaterThan(roadAt(0.5, false).level);
    expect(roadAt(0.5, true).band).toBeGreaterThan(roadAt(0.5, false).band);
  });
});
