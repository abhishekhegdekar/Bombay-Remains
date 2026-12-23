import { describe, expect, it } from 'vitest';
import { ROADBLOCK } from '../src/data/campaign';
import { FootWorld } from '../src/systems/foot';
import { crossesBox, LeaveWalk, routeRound, type CarBox, type Point } from '../src/systems/leave';

const DT = 1 / 60;
const car: CarBox = { x: 5, y: 5, hw: 1, hd: 2.4 };

describe('routeRound', () => {
  it('goes straight when the car is not in the way', () => {
    expect(routeRound([0, 0], [2, 9], car)).toEqual([[2, 9]]);
  });
  it('walks round the car, never through it', () => {
    const goal: Point = [6.5, 5];
    const path: Point[] = [[2, 5], ...routeRound([2, 5], goal, car)];
    expect(path.length).toBeGreaterThan(2);
    expect(path[path.length - 1]).toEqual(goal);
    for (let i = 1; i < path.length; i++) expect(crossesBox(path[i - 1]!, path[i]!, car, 0.3)).toBe(false);
  });
});

describe('LeaveWalk', () => {
  it('eases to a stop at the door, turns to it, then climbs in', () => {
    const w = new LeaveWalk({ x: 0, y: 0, heading: 0, speed: 4 }, [[3, 0]], { x: 3, y: 0, face: Math.PI / 2, board: true }, 3);
    let last = w.speed;
    let maxDrop = 0;
    const seen = new Set<string>();
    for (let t = 0; t < 5; t += DT) {
      w.update(DT);
      seen.add(w.stage);
      if (w.stage === 'walk') maxDrop = Math.max(maxDrop, last - w.speed);
      last = w.speed;
    }
    expect([...seen]).toEqual(['walk', 'turn', 'board', 'done']);
    expect(maxDrop).toBeLessThan(0.3);
    expect(w.aboard).toBe(true);
    expect(w.x).toBeCloseTo(3, 1);
    expect(Math.sin(w.heading)).toBeCloseTo(1, 1);
  });
});

describe('leaving a level', () => {
  const leave = (setup?: (w: FootWorld) => void): FootWorld => {
    // (Without its mission: this is only about walking out.)
    const w = new FootWorld(3, { ...ROADBLOCK, tasks: undefined });
    setup?.(w);
    w.found = w.level.goal;
    for (const z of w.zombies) z.active = false;
    w.y = 2.4;
    for (let i = 0; i < 120 && !w.escaped; i++) w.update(DT, 0, -1, false);
    expect(w.escaped).toBe(true);
    return w;
  };
  it('walks on out and then stands still: no walking on the spot', () => {
    const w = leave();
    const y0 = w.y;
    expect(w.gone).toBe(false);
    for (let i = 0; i < 240; i++) w.update(DT, 0, 0, false);
    expect(w.gone).toBe(true);
    expect(w.moving).toBe(false);
    expect(w.y).toBeLessThan(y0 - 1.5);
    const at = [w.x, w.y];
    w.update(DT, 0, -1, false);
    expect([w.x, w.y]).toEqual(at);
  });
  it('moves whenever it says it is moving', () => {
    const w = leave();
    for (let i = 0; i < 240; i++) {
      const [x, y] = [w.x, w.y];
      w.update(DT, 0, 0, false);
      if (w.moving) expect(Math.hypot(w.x - x, w.y - y)).toBeGreaterThan(0.0005);
    }
  });
  it('goes to the SUV and gets in when there is one, and nothing hurts him on the way', () => {
    const w = leave((q) => {
      q.way = { out: { x: 13, y: -2.8, face: -Math.PI / 2, board: true }, car: { x: 13, y: -4.2, hw: 2.4, hd: 0.95 } };
    });
    const hp = w.hp;
    Object.assign(w.zombies[0]!, { active: true, down: 0, hp: 3, x: w.x, y: w.y + 0.6, seen: true, hunt: 9 });
    for (let i = 0; i < 300; i++) w.update(DT, 0, 0, false);
    expect(w.leave!.aboard).toBe(true);
    expect(w.hp).toBe(hp);
  });
  it('is over at the SUV itself, on any side of it, when it is parked well inside the level', () => {
    // As in the car park at home: the compass points at the driver's door, metres from the back wall.
    const car = { x: 15, y: 30.8, hw: 0.95, hd: 2.4 };
    const out = { x: 16.37, y: 30.62, face: 2.96, board: true };
    const at = (x: number, y: number, door = false): boolean => {
      const w = new FootWorld(3, { layout: 'pump', width: 22, depth: 40, goal: 0, supplies: [], zombies: {}, crates: 0, exitBack: true });
      w.way = { out, car, door };
      [w.x, w.y] = [x, y];
      w.update(DT, 0, 0, false);
      return w.escaped;
    };
    for (const [x, y] of [[16.4, 30.6], [13.6, 30.8], [15, 27.9], [15, 33.7], [16.6, 33]] as const) expect(at(x, y), `${x},${y}`).toBe(true);
    for (const [x, y] of [[11, 30.8], [15, 26.5], [19.5, 30.6]] as const) expect(at(x, y), `${x},${y}`).toBe(false);
    // A car on the far side of a doorway is not reached through the wall.
    expect(at(16.4, 30.6, true)).toBe(false);
  });
  it('is back to normal on a retry', () => {
    const w = leave();
    w.reset(4);
    expect(w.leave).toBeNull();
    expect(w.gone).toBe(false);
  });
});
