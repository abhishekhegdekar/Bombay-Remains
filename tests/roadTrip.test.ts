import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { ObstacleKind } from '../src/data/obstacles';
import { VEHICLES } from '../src/data/vehicles';
import { CAMPS, CAMP_ORDER } from '../src/data/campaign';
import { laneCenter } from '../src/systems/collision';
import { World, type RunRules } from '../src/systems/world';
import {
  addNoise, breakPart, clingDrag, directorMul, fadeNoise, moraleCharge, PARTS, ROAD_EVENTS, roadEventFor, zombieMul,
} from '../src/systems/roadTrip';
import { defaultSave, parseSave } from '../src/storage/save';

const STORY: RunRules = { fuel: true, ram: 1, gun: 0, tank: 1, road: true };

function story(rules: Partial<RunRules> = {}, seed = 3): World {
  const w = new World(VEHICLES.rig, seed);
  w.configure(VEHICLES.rig, 3, { puddleRate: 0, specialRate: 0, specials: {} }, { ...STORY, ...rules });
  w.reset(seed);
  for (const k of w.obstacles) k.active = false;
  return w;
}

const zombieAhead = (w: World): void => {
  const o = w.obstacles.find((k) => !k.active)!;
  Object.assign(o, { active: true, kind: ObstacleKind.Zombie, x: laneCenter(w.lanePos), y: w.dist + 1.5, hit: false, passed: false, motion: 0, down: 0, cleared: 0, variant: 0 });
};

describe('noise and the pacing director', () => {
  it('noise builds, caps at 1 and fades on a quiet road', () => {
    let n = addNoise(0, 0.7);
    n = addNoise(n, 0.7);
    expect(n).toBe(1);
    expect(fadeNoise(n, 5)).toBeLessThan(1);
    expect(fadeNoise(0.1, 10)).toBe(0);
  });

  it('eases off when the SUV is hurt or nearly dry, and pushes when it is untouched', () => {
    const fine = directorMul({ dents: 5, maxDents: 5, fuel: 0.8, clean: 0 });
    const hurt = directorMul({ dents: 1, maxDents: 5, fuel: 0.8, clean: 0 });
    const dry = directorMul({ dents: 5, maxDents: 5, fuel: 0.1, clean: 0 });
    const cruising = directorMul({ dents: 5, maxDents: 5, fuel: 0.8, clean: 1500 });
    expect(hurt).toBeLessThan(fine);
    expect(dry).toBeLessThan(fine);
    expect(cruising).toBeGreaterThan(fine);
    expect(zombieMul(1, 1)).toBeGreaterThan(zombieMul(1, 0));
    expect(zombieMul(0.1, 0)).toBeGreaterThanOrEqual(0.5);
  });

  it('a Story drive gets louder when it rams and the director sets the zombie rate', () => {
    const w = story();
    w.invuln = 99;
    zombieAhead(w);
    for (let i = 0; i < 30; i++) {
      w.update(STEP);
      w.clearEvents();
    }
    expect(w.noise).toBeGreaterThan(0);
  });
});

describe('clingers', () => {
  it('some rammed zombies grab on, slow the SUV, and the kerb scrapes them off', () => {
    let w: World | null = null;
    for (let seed = 1; seed < 80 && !w; seed++) {
      const t = story({}, seed);
      for (let k = 0; k < 6 && t.clingers === 0; k++) {
        zombieAhead(t);
        for (let i = 0; i < 20; i++) {
          t.update(STEP);
          t.clearEvents();
        }
      }
      if (t.clingers > 0) w = t;
    }
    expect(w).not.toBeNull();
    const n = w!.clingers;
    expect(clingDrag(n)).toBeLessThan(1);
    // Steer into the outside lane and hold it there.
    w!.steer(-1);
    w!.steer(-1);
    let off = 0;
    for (let i = 0; i < 120; i++) {
      w!.invuln = 99;
      w!.update(STEP);
      off += w!.events.unclung;
      w!.clearEvents();
    }
    expect(off).toBeGreaterThan(0);
    expect(w!.clingers).toBe(n - off);
  });

  it('a shove throws them all off', () => {
    const w = story();
    w.clingers = 2;
    w.charge = 1;
    expect(w.useAbility()).toBe(true);
    expect(w.clingers).toBe(0);
    expect(w.events.unclung).toBe(2);
  });
});

describe('part damage', () => {
  it('a dent sometimes breaks a part that is still whole', () => {
    expect(breakPart([], 0.9, 0.1)).toBeNull();
    expect(breakPart([], 0.1, 0)).toBe('tyre');
    expect(breakPart(['tyre'], 0.1, 0)).toBe('lights');
    expect(breakPart([...PARTS], 0.1, 0.5)).toBeNull();
  });

  it('a flat tyre slows steering and a leaking radiator burns fuel', () => {
    const ok = story();
    const flat = story({ parts: ['tyre'] });
    expect(flat.laneTime).toBeGreaterThan(ok.laneTime);
    const leak = story({ parts: ['radiator'] });
    for (const w of [ok, leak]) {
      for (let i = 0; i < 120; i++) {
        w.invuln = 99;
        w.update(STEP);
        w.clearEvents();
      }
    }
    expect(leak.fuel).toBeLessThan(ok.fuel);
  });

  it('Free Run never breaks parts or grabs on', () => {
    const w = new World(VEHICLES.rig, 5);
    w.reset(5);
    expect(w.rules.road).toBeFalsy();
    expect(w.parts).toEqual([]);
  });
});

describe('road events and morale', () => {
  it('about every other drive has one, never the last, never twice', () => {
    const seen: string[] = [];
    let count = 0;
    for (let i = 0; i < 10; i++) {
      const e = roadEventFor(i, 10, seen, 0);
      if (e) {
        expect(seen).not.toContain(`ev:${e.id}`);
        seen.push(`ev:${e.id}`);
        count++;
      }
    }
    expect(count).toBeGreaterThanOrEqual(3);
    expect(count).toBeLessThanOrEqual(5);
    expect(roadEventFor(9, 10, [], 0)).toBeNull();
  });

  it('every event is a choice that moves fuel, scrap, parts or morale', () => {
    for (const e of ROAD_EVENTS) {
      expect(e.scene.choice!.options.length).toBeGreaterThanOrEqual(2);
      for (const o of e.scene.choice!.options) expect(o.fuel || o.scrap || o.fix || o.morale, `${e.id}: ${o.label}`).toBeTruthy();
    }
  });

  it('morale changes the ability charge, and the save keeps morale, parts and noise', () => {
    expect(moraleCharge(90)).toBeGreaterThan(moraleCharge(60));
    expect(moraleCharge(10)).toBeLessThan(moraleCharge(60));
    const d = defaultSave();
    expect(d.campaign.morale).toBe(60);
    Object.assign(d.campaign, { morale: 85, parts: ['tyre', 'lights'], noisy: true });
    const back = parseSave(JSON.stringify(d));
    expect(back.campaign.morale).toBe(85);
    expect(back.campaign.parts).toEqual(['tyre', 'lights']);
    expect(back.campaign.noisy).toBe(true);
    const bad = parseSave(JSON.stringify({ ...d, campaign: { ...d.campaign, morale: 'x', parts: ['wings'] } }));
    expect(bad.campaign.morale).toBe(60);
    expect(bad.campaign.parts).toEqual([]);
  });

  it('every route has enough drives for road events', () => {
    for (const id of CAMP_ORDER) expect(CAMPS[id].nodes.filter((n) => n.kind === 'drive').length).toBeGreaterThanOrEqual(6);
  });
});
