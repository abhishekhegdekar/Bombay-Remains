import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { MAPS } from '../src/data/maps';
import { VEHICLES, type VehicleId } from '../src/data/vehicles';
import {
  DISTRICT_LEN, DISTRICTS, FARE, FORK, districtAt, ghostLane, levelFor, packGhost, reportCard, unpackGhost, weekKey, weeklyRoad,
} from '../src/systems/freeRun';
import { laneCenter } from '../src/systems/collision';
import { FREE_RULES, World } from '../src/systems/world';

const mumbai = MAPS.mumbai;

/** A Free Run on Mumbai with every system on, invulnerable so it keeps going. */
function run(id: VehicleId = 'auto', seed = 5): World {
  const w = new World(VEHICLES[id], seed, mumbai.laneCount, mumbai.mix);
  w.configure(VEHICLES[id], mumbai.laneCount, mumbai.mix, { ...FREE_RULES, city: 'mumbai', forks: true, fares: true });
  w.reset(seed);
  return w;
}

const driveTo = (w: World, metres: number, each?: (w: World) => void): void => {
  for (let i = 0; i < 60 * 600 && w.dist < metres; i++) {
    w.invuln = 99;
    w.update(STEP);
    each?.(w);
    w.clearEvents();
  }
};

describe('districts', () => {
  it('every city has named districts, and the run moves through them in order', () => {
    for (const id of ['mumbai', 'bangalore', 'newyork', 'london']) expect(DISTRICTS[id]!.length).toBeGreaterThanOrEqual(5);
    expect(districtAt('mumbai', 0)!.district.name).toBe('Dadar');
    expect(districtAt('mumbai', DISTRICT_LEN + 1)!.index).toBe(1);
    expect(districtAt('nowhere', 10)).toBeNull();
  });

  it('a run announces each district as it enters it', () => {
    const w = run();
    const seen: string[] = [];
    driveTo(w, DISTRICT_LEN * 2 + 10, (x) => x.events.district && seen.push(x.events.district));
    expect(seen).toEqual(['Dadar', 'Worli Sea Face', 'Crawford Market']);
  });
});

describe('forks', () => {
  it('keeping left takes the market lane: more coins on the road', () => {
    const w = run();
    let warned = false;
    let side: string | null = null;
    driveTo(w, FORK.first + 5, (x) => {
      // Hold the left lane.
      if (x.targetLane > 0) x.steer(-1);
      warned ||= x.events.forkAhead;
      side ??= x.events.fork;
    });
    expect(warned).toBe(true);
    expect(side).toBe('market');
  });

  it('keeping right takes the flyover: faster', () => {
    const w = run();
    driveTo(w, FORK.first + 30, (x) => {
      if (x.targetLane < x.laneCount - 1) x.steer(1);
    });
    expect(w.fork).toBe('flyover');
    const fast = w.speed;
    driveTo(w, FORK.first + FORK.len + 30);
    expect(w.fork).toBeNull();
    expect(w.speed).toBeLessThan(fast);
  });
});

describe('fares', () => {
  it('pick up a fare at the kerb and drop them off for coins', () => {
    const w = run('auto');
    let picked = false;
    let paid = 0;
    driveTo(w, 2500, (x) => {
      // Drive to any waiting fare.
      const f = x.coins.find((c) => c.active && c.fare === 1 && c.y > x.dist);
      if (f && !x.fare) {
        const lane = Math.round((f.x - laneCenter(0)) / (laneCenter(1) - laneCenter(0)));
        if (lane !== x.targetLane) x.steer(lane < x.targetLane ? -1 : 1);
      }
      picked ||= x.events.farePicked;
      paid += x.events.farePaid;
    });
    expect(picked).toBe(true);
    expect(paid).toBeGreaterThanOrEqual(FARE.pay);
    expect(w.faresDone).toBeGreaterThan(0);
  });

  it('only autos and cabs take fares', () => {
    const w = run('hatch');
    driveTo(w, 1500);
    expect(w.coins.some((c) => c.active && c.fare)).toBe(false);
    expect(w.faresDone).toBe(0);
  });
});

describe('ghost, weekly road, levels and the report card', () => {
  it('a ghost packs and unpacks to the same lanes, and is read between samples', () => {
    const lanes = [0, 0.25, 1, 1.5, 2, 2];
    const back = unpackGhost(packGhost(lanes));
    expect(back).toEqual(lanes);
    expect(ghostLane(back, 4 * 2.5)).toBeCloseTo(1.25);
    expect(ghostLane(back, 999)).toBeNull();
  });

  it('a run records its lanes for the ghost', () => {
    const w = run();
    driveTo(w, 400);
    expect(w.track.length).toBeGreaterThan(90);
  });

  it('the weekly road is the same all week and changes the next', () => {
    const mon = weekKey(new Date('2026-11-30T00:30:00Z'));
    const sun = weekKey(new Date('2026-12-06T23:30:00Z'));
    const next = weekKey(new Date('2026-12-07T00:30:00Z'));
    expect(mon).toBe(sun);
    expect(next).toBe(mon + 1);
    const maps = ['mumbai', 'london'];
    expect(weeklyRoad(mon, maps)).toEqual(weeklyRoad(sun, maps));
    expect(weeklyRoad(next, maps).seed).not.toBe(weeklyRoad(mon, maps).seed);
  });

  it('levels need a little more road each time', () => {
    expect(levelFor(0).level).toBe(1);
    expect(levelFor(1500).level).toBe(2);
    expect(levelFor(1500 + 2000).level).toBe(3);
    expect(levelFor(1499).into).toBe(1499);
  });

  it('the report card rewards a long, clean, busy run', () => {
    const great = reportCard({ dist: 3000, best: 2500, nearMisses: 20, bestCombo: 7, cleanDist: 3000, coins: 80, fares: 2, abilities: 3 });
    const poor = reportCard({ dist: 300, best: 2500, nearMisses: 1, bestCombo: 1, cleanDist: 50, coins: 3, fares: 0, abilities: 0 });
    expect(great.grade).toBe('S');
    expect(['C', 'D']).toContain(poor.grade);
    expect(poor.notes.some((n) => n.startsWith('Tip'))).toBe(true);
    expect(great.notes.length).toBeLessThanOrEqual(3);
  });
});
