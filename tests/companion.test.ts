import { describe, expect, it } from 'vitest';
import { FootWorld, MALL_TEST, type FootLevel } from '../src/systems/foot';
import { APARTMENT, FLAT, GATES, MALL, PUMP, ROADBLOCK, STAIRWELL } from '../src/data/campaign';
import { questsFor } from '../src/data/quests';
import { Companion, GAP_MAX } from '../src/systems/companion';
import { Rng } from '../src/core/rng';

const DT = 1 / 60;

const LEVELS: Array<[string, FootLevel]> = [
  ['mall', MALL], ['mall test', MALL_TEST], ['apartment', APARTMENT], ['pump', PUMP], ['gates', GATES], ['roadblock', ROADBLOCK],
  ['flat', FLAT], ['stairwell', STAIRWELL], ...questsFor('Lonavala').flatMap((q) => (q.level ? [[`camp ${q.id}`, q.level] as [string, FootLevel]] : [])),
];

/**
 * A bot walks Raj round the level for a minute and a half: to random spots, round shelves, back on
 * itself, with the odd dodge. Sheru must never stand still while Raj is getting away for 2 s.
 */
function run(level: FootLevel, seed: number): { worst: number; recoveries: number; maxGap: number } {
  const w = new FootWorld(seed, level);
  // Nothing to fight: this is about walking.
  for (const z of w.zombies) z.active = false;
  w.zombies.length = 0;
  const world = { blocked: (x: number, y: number, r: number) => w.blocked(x, y, r), width: level.width, depth: level.depth };
  const dog = new Companion();
  dog.reset(world, w, w.facing);
  expect(w.blocked(dog.x, dog.y, 0.25)).toBe(false);
  const rng = new Rng(seed * 31 + 7);
  // The foot camera sits behind Raj looking up the level: roughly this much ground is on screen.
  const onScreen = (x: number, y: number): boolean => Math.abs(x - w.x) < 9 && y > w.y - 5 && y < w.y + 13;
  let target: [number, number] = [w.x, w.y];
  let rajStuck = 0;
  let held = 0;
  let worst = 0;
  let maxGap = 0;
  let lastX = dog.x;
  let lastY = dog.y;
  for (let i = 0; i < 60 * 90; i++) {
    if (Math.hypot(target[0] - w.x, target[1] - w.y) < 0.5 || rajStuck > 0.7) {
      for (let k = 0; k < 40; k++) {
        target = [rng.range(1, level.width - 1), rng.range(1, level.depth - 1)];
        if (!w.blocked(target[0], target[1], 0.4)) break;
      }
      rajStuck = 0;
    }
    const px = w.x;
    const py = w.y;
    const pause = Math.floor(i / 60) % 9 === 8; // Raj stops now and then.
    const mx = pause ? 0 : target[0] - w.x;
    const my = pause ? 0 : target[1] - w.y;
    w.update(DT, mx, my, false, i % 400 === 0);
    if (!pause && Math.hypot(w.x - px, w.y - py) < 0.01) rajStuck += DT;
    const bx = dog.x;
    const by = dog.y;
    dog.update(DT, world, w, [], onScreen);
    // A jump (more than a running stride in one frame) must start and end off screen.
    if (Math.hypot(dog.x - bx, dog.y - by) > 0.3) expect(onScreen(bx, by) || onScreen(dog.x, dog.y), `${level.layout}: Sheru jumped in view`).toBe(false);
    expect(w.blocked(dog.x, dog.y, 0.24), `${level.layout}: Sheru inside a wall`).toBe(false);
    const gap = dog.gap(w);
    maxGap = Math.max(maxGap, gap);
    // Held: Raj is more than a stride past where Sheru should be, and Sheru isn't moving.
    if (gap > GAP_MAX + 1 && Math.hypot(dog.x - lastX, dog.y - lastY) < 0.02) held += DT;
    else held = 0;
    worst = Math.max(worst, held);
    lastX = dog.x;
    lastY = dog.y;
  }
  return { worst, recoveries: dog.recoveries, maxGap };
}

describe('Sheru on foot', () => {
  it('never gets stuck for more than 2 s on any on-foot layout', () => {
    for (const [name, level] of LEVELS) {
      for (const seed of [1, 2, 3]) {
        const r = run(level, seed);
        expect(r.worst, `${name} seed ${seed}`).toBeLessThan(2);
      }
    }
    // Simulates every layout three times over: give it room when the whole suite runs in parallel.
  }, 30_000);

  it('keeps his distance: waits when Raj stops instead of running into him', () => {
    const w = new FootWorld(1, MALL);
    const world = { blocked: (x: number, y: number, r: number) => w.blocked(x, y, r), width: MALL.width, depth: MALL.depth };
    const dog = new Companion();
    dog.reset(world, w, w.facing);
    for (let i = 0; i < 60 * 3; i++) {
      w.update(DT, 0, 1, false);
      dog.update(DT, world, w);
    }
    for (let i = 0; i < 60 * 2; i++) {
      w.update(DT, 0, 0, false);
      dog.update(DT, world, w);
    }
    const d = Math.hypot(dog.x - w.x, dog.y - w.y);
    expect(d).toBeGreaterThan(0.9);
    expect(d).toBeLessThan(2.6);
    expect(dog.speed).toBe(0);
  });

  it('never jumps where the player can see', () => {
    const w = new FootWorld(2, ROADBLOCK);
    const world = { blocked: (x: number, y: number, r: number) => w.blocked(x, y, r), width: ROADBLOCK.width, depth: ROADBLOCK.depth };
    const dog = new Companion();
    dog.reset(world, w, w.facing);
    // A wall of people on the trail and everything on screen: he may be held, but must not jump.
    const crowd = Array.from({ length: 30 }, (_, i) => ({ x: (i % 10) * 0.5 + w.x - 2.5, y: w.y - 0.3 + Math.floor(i / 10) * 0.4 }));
    for (let i = 0; i < 60 * 4; i++) {
      w.update(DT, 0, 1, false);
      const bx = dog.x;
      const by = dog.y;
      dog.update(DT, world, w, crowd, () => true);
      expect(Math.hypot(dog.x - bx, dog.y - by)).toBeLessThan(0.2);
    }
  });
});
