import { describe, expect, it } from 'vitest';
import { FootWorld, PISTOL, ZOMBIES, type FootLevel } from '../src/systems/foot';
import { campaignNodes, CAMP_ORDER } from '../src/data/campaign';

const STEP = 1 / 60;
const room = (extra: Partial<FootLevel> = {}): FootLevel => ({ layout: 'flat', width: 20, depth: 30, goal: 1, supplies: ['part'], zombies: {}, crates: 6, ...extra });

describe('pistol', () => {
  it('is found in chapter 4 on every road, and nowhere before it', () => {
    for (const camp of CAMP_ORDER) {
      const nodes = campaignNodes(camp);
      const at = nodes.findIndex((n) => n.kind === 'foot' && n.level.pistol);
      expect(at).toBeGreaterThan(0);
      const ch4 = nodes.findIndex((n) => n.chapter?.[0] === 4);
      expect(ch4).toBeGreaterThan(0);
      expect(at).toBeGreaterThan(ch4);
    }
  });

  it('lies in a crate until Raj has it, then that crate is gone and some scrap crates hold rounds', () => {
    const w = new FootWorld();
    w.reset(5, room({ pistol: { name: 'Pistol' } }));
    expect(w.crates.filter((c) => c.kind === 'pistol')).toHaveLength(1);
    expect(w.crates.some((c) => c.kind === 'ammo')).toBe(false);
    w.hasPistol = true;
    w.reset(5, room({ pistol: { name: 'Pistol' } }));
    expect(w.crates.some((c) => c.kind === 'pistol')).toBe(false);
    expect(w.crates.filter((c) => c.kind === 'ammo').length).toBeGreaterThan(0);
  });

  it('picking it up arms Raj and does not count toward the goal', () => {
    const w = new FootWorld();
    w.reset(5, room({ pistol: { name: 'Pistol', at: [10, 2] } }));
    w.x = 10;
    w.y = 2;
    for (let t = 0; t < 2; t += STEP) w.update(STEP, 0, 0, false);
    expect(w.hasPistol).toBe(true);
    expect(w.mag).toBe(PISTOL.mag);
    expect(w.found).toBe(0);
  });

  it('shoots the zombie ahead, spends a round, and is loud', () => {
    const w = new FootWorld();
    w.reset(3, room({ zombies: { walker: 2 } }));
    w.hasPistol = true;
    w.mag = 2;
    w.ammo = 0;
    const [a, b] = w.zombies;
    a!.x = w.x;
    a!.y = w.y + 5;
    b!.x = w.x + 6;
    b!.y = w.y - 4;
    w.facing = Math.PI / 2;
    w.update(STEP, 0, 0, false, false, true);
    expect(w.events.shot && w.events.shotHit).toBe(true);
    expect(w.mag).toBe(1);
    expect(a!.hp).toBeLessThan(ZOMBIES.walker.hp);
    expect(b!.hp).toBe(ZOMBIES.walker.hp);
    // The zombie behind Raj heard it.
    expect(b!.hunt).toBeGreaterThan(0);
  });

  it('reloads from spare rounds, and clicks when there are none', () => {
    const w = new FootWorld();
    w.reset(3, room());
    w.hasPistol = true;
    w.mag = 0;
    w.ammo = 5;
    w.update(STEP, 0, 0, false, false, true);
    expect(w.events.reload).toBe(true);
    for (let t = 0; t < PISTOL.reload + 0.1; t += STEP) w.update(STEP, 0, 0, false);
    expect(w.mag).toBe(5);
    expect(w.ammo).toBe(0);
    for (let i = 0; i < 5; i++) {
      w.update(STEP, 0, 0, false, false, true);
      for (let t = 0; t < 0.4; t += STEP) w.update(STEP, 0, 0, false);
    }
    expect(w.mag).toBe(0);
    w.clearEvents();
    w.update(STEP, 0, 0, false, false, true);
    expect(w.events.dry).toBe(true);
  });
});
