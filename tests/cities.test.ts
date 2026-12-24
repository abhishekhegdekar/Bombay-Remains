import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { VEHICLES } from '../src/data/vehicles';
import { MAPS, MAP_ORDER } from '../src/data/maps';
import { HIGHWAY_ROAD, legRoad } from '../src/data/story';
import { SIGHT_BLOCKS } from '../src/render3d/sights';
import { FREE_RULES, World } from '../src/systems/world';
import { addRun, fillMissions, missionText, newMission, type RunResult } from '../src/systems/missions';

describe('Cities', () => {
  it('Free Run has four cities and three story roads, dearest last, and no Thane', () => {
    expect(MAP_ORDER).toEqual(['mumbai', 'deadcity', 'konkan', 'bangalore', 'ghat', 'newyork', 'london']);
    expect(MAP_ORDER.map((m) => MAPS[m].price)).toEqual([0, 0, 1000, 1500, 2200, 3000, 4500]);
    expect('thane' in MAPS).toBe(false);
  });

  it('each city has its own look, grip, road event, card and landmark', () => {
    const seen = new Set<string>();
    for (const id of MAP_ORDER) {
      const m = MAPS[id];
      expect(m.intro.line.length).toBeGreaterThan(10);
      expect(m.intro.tip.length).toBeGreaterThan(10);
      expect(m.grip).toBeGreaterThan(0.5);
      expect(m.mix.specials[m.event.kind], `${id} event kind is in its mix`).toBeGreaterThan(0);
      seen.add(`${m.weather}|${m.light.sky}|${m.style.terrain}|${m.style.landmark}|${m.music}`);
    }
    expect(seen.size).toBe(MAP_ORDER.length);
  });

  it('the story highway has its own style', () => {
    const road = legRoad('highway', 'day', 0.5, 'NH 48');
    expect(road.style.terrain).toBe('highway');
    expect(road.style.chawls).toBe(HIGHWAY_ROAD.style.chawls);
    expect(road.style.lake).toBe(false);
  });

  it('slippery cities slow lane changes', () => {
    const dry = new World(VEHICLES.auto, 1);
    dry.configure(VEHICLES.auto, 3, MAPS.bangalore.mix, { ...FREE_RULES, grip: 1 });
    const snow = new World(VEHICLES.auto, 1);
    snow.configure(VEHICLES.auto, 3, MAPS.newyork.mix, { ...FREE_RULES, grip: MAPS.newyork.grip });
    expect(snow.laneTime).toBeGreaterThan(dry.laneTime);
  });

  it('a road event starts on schedule and fills the road with its kind', () => {
    const m = MAPS.newyork;
    const w = new World(VEHICLES.auto, 3);
    w.configure(VEHICLES.auto, m.laneCount, m.mix, { ...FREE_RULES, event: { ...m.event, every: 120, len: 200 } });
    w.reset(3);
    w.invuln = 1e9;
    let started: string | null = null;
    for (let i = 0; i < 60 * 30 && !started; i++) {
      w.update(STEP);
      started = w.events.cityEvent;
      w.clearEvents();
    }
    expect(started).toBe(m.event.text);
    for (let i = 0; i < 60 * 6; i++) {
      w.update(STEP);
      w.clearEvents();
    }
    const vents = w.obstacles.filter((o) => o.active && o.kind === m.event.kind).length;
    expect(vents).toBeGreaterThan(1);
  });

  it('real places on a road never stand on each other for the first 20 km', () => {
    for (const id of MAP_ORDER) {
      const taken: Array<[number, number, string]> = [];
      for (const s of MAPS[id].sights ?? []) for (let at = s.from; at < 20000; at += s.every) taken.push([at, at + (SIGHT_BLOCKS[s.kind] + 1) * 24, s.kind]);
      taken.sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < taken.length; i++) expect(taken[i]![0], `${id}: ${taken[i - 1]![2]} and ${taken[i]![2]}`).toBeGreaterThanOrEqual(taken[i - 1]![1]);
    }
  });

  it('the dead city is ram and gun work: the SUV knocks zombies down and never runs dry', () => {
    const m = MAPS.deadcity;
    expect(m.dead).toBe(true);
    const w = new World(VEHICLES.rig, 3, m.laneCount, m.mix);
    w.configure(VEHICLES.rig, m.laneCount, m.mix, { ...FREE_RULES, ram: 1, gun: 1, grip: m.grip, event: m.event, city: m.id });
    w.reset(3);
    for (let i = 0; i < 60 * 60; i++) {
      w.invuln = 9;
      w.update(STEP);
      w.clearEvents();
    }
    expect(w.alive).toBe(true);
    expect(w.fuel).toBe(1);
    expect(w.kills).toBeGreaterThan(15);
  });

  it('city missions count only runs in their city', () => {
    const ms = newMission('city', 0, 'london');
    expect(missionText(ms)).toContain('London');
    const run = (map: string): RunResult => ({ dist: 600, nearMisses: 0, bestCombo: 0, coins: 0, cleanDist: 0, powers: 0, map });
    addRun(ms, run('mumbai'));
    expect(ms.progress).toBe(0);
    addRun(ms, run('london'));
    expect(ms.progress).toBe(600);
    const list = fillMissions([], 0, (n) => n - 1, ['mumbai', 'bangalore']);
    const city = list.find((x) => x.kind === 'city');
    expect(city?.map).toBe('bangalore');
  });
});
