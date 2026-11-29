import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, newlyEarned, unlock } from '../src/systems/achievements';
import { Gamepad, type PadLike } from '../src/core/gamepad';
import { FootWorld } from '../src/systems/foot';
import { VEHICLES } from '../src/data/vehicles';
import { World } from '../src/systems/world';
import { STEP } from '../src/core/loop';
import { defaultSave, parseSave } from '../src/storage/save';

const pad = (pressed: number[], axes = [0, 0]): PadLike => ({
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
  axes,
});

describe('achievements', () => {
  it('has 30 with unique ids', () => {
    expect(ACHIEVEMENTS).toHaveLength(30);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(30);
  });

  it('unlocks from the save once, and feats on request', () => {
    const s = defaultSave();
    expect(newlyEarned(s)).toEqual([]);
    s.runs = 1;
    s.totals.dist = 12000;
    const got = unlock(s).map((a) => a.id);
    expect(got).toEqual(expect.arrayContaining(['first', 'km10']));
    expect(unlock(s)).toEqual([]);
    expect(unlock(s, 'nogun').map((a) => a.id)).toEqual(['nogun']);
    expect(unlock(s, 'nogun')).toEqual([]);
    const back = parseSave(JSON.stringify(s));
    expect(back.achievements).toEqual(expect.arrayContaining(['first', 'km10', 'nogun']));
  });
});

describe('game controller', () => {
  it('fires a button once per press and flicks the stick into lane changes', () => {
    const g = new Gamepad();
    expect(g.read(pad([0])).pressed.has('a')).toBe(true);
    expect(g.read(pad([0])).pressed.has('a')).toBe(false);
    expect(g.read(pad([0])).held.has('a')).toBe(true);
    g.read(pad([], [-0.9, 0]));
    expect(g.flick).toBe(-1);
    g.read(pad([], [-0.9, 0]));
    expect(g.flick).toBe(0);
    const s = g.read(pad([], [0.1, -0.1]));
    expect(s.x).toBe(0);
    expect(g.read(null).connected).toBe(false);
  });
});

describe('Story assist', () => {
  it('keeps the last dent and the last drop of fuel', () => {
    const w = new World(VEHICLES.rig, 2);
    w.configure(VEHICLES.rig, 3, { puddleRate: 0, specialRate: 0, specials: {} }, { fuel: true, ram: 1, gun: 0, tank: 0.01, assist: true });
    w.reset(2);
    w.dents = 1;
    for (let i = 0; i < 600; i++) {
      w.update(STEP);
      w.clearEvents();
    }
    expect(w.alive).toBe(true);
    expect(w.dents).toBe(1);
    expect(w.fuel).toBeGreaterThan(0);
  });

  it('keeps Raj on his feet, and the compass points somewhere', () => {
    const f = new FootWorld(4);
    f.assist = true;
    for (let i = 0; i < 60 * 40; i++) f.update(STEP, 0, 0, false, false);
    expect(f.alive).toBe(true);
    expect(f.hp).toBeGreaterThanOrEqual(1);
    expect(f.target()).not.toBeNull();
  });
});
