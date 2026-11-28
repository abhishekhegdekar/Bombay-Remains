import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { VEHICLES } from '../src/data/vehicles';
import { STORY_ROAD } from '../src/data/story';
import { storyRules } from '../src/data/upgrades';
import { CHEST_COINS, World, type PowerKind } from '../src/systems/world';
import { laneCenter } from '../src/systems/collision';

/** Puts a power-up right under the player and steps once. */
function take(w: World, k: PowerKind): void {
  const c = w.coins.find((x) => !x.active)!;
  Object.assign(c, { active: true, fuel: false, power: k, x: laneCenter(w.lanePos), y: w.dist + 0.2 });
  w.update(STEP);
}

describe('power-ups', () => {
  it('appear on Free Run roads, never in Story Mode', () => {
    const free = new World(VEHICLES.auto, 3);
    free.reset(3);
    let seen = 0;
    for (let i = 0; i < 60 * 60 && free.alive; i++) {
      free.invuln = 99;
      free.update(STEP);
      seen = Math.max(seen, free.coins.filter((c) => c.active && c.power).length);
    }
    expect(seen).toBeGreaterThan(0);
    const story = new World(VEHICLES.rig, 3, STORY_ROAD.laneCount, STORY_ROAD.mix);
    story.configure(VEHICLES.rig, STORY_ROAD.laneCount, STORY_ROAD.mix, storyRules({}));
    story.reset(3);
    for (let i = 0; i < 60 * 60 && story.alive; i++) {
      story.invuln = 99;
      story.fuel = 1;
      story.update(STEP);
      expect(story.coins.some((c) => c.active && c.power)).toBe(false);
    }
  });
  it('a chest pays coins, double coins doubles, the shield takes one hit', () => {
    const w = new World(VEHICLES.auto, 1);
    w.reset(1);
    take(w, 'chest');
    expect(w.coinCount).toBe(CHEST_COINS);
    take(w, 'double');
    expect(w.powerT.double).toBeGreaterThan(0);
    take(w, 'shield');
    expect(w.shield).toBe(true);
    const dents = w.dents;
    (w as unknown as { dent(px: number): void }).dent(0);
    expect(w.dents).toBe(dents);
    expect(w.shield).toBe(false);
    expect(w.powersTaken).toBe(3);
  });
});
