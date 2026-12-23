import { describe, expect, it } from 'vitest';
import { FootWorld, type FootLevel } from '../src/systems/foot';
import { HOUSE_OPENINGS } from '../src/systems/footPlaces';
import { BOARD, Field, type Step } from '../src/systems/footTasks';

const DT = 1 / 60;
const house = (tasks: Step[], more: Partial<FootLevel> = {}): FootLevel => ({
  layout: 'house', look: 'farm', width: 26, depth: 30, openings: HOUSE_OPENINGS, goal: 0, supplies: [], zombies: {}, crates: 0, tasks, ...more,
});
const yard = (tasks: Step[], more: Partial<FootLevel> = {}): FootLevel => ({
  layout: 'camp', width: 28, depth: 34, goal: 0, supplies: [], zombies: {}, crates: 0, tasks, ...more,
});
const wait = (w: FootWorld, sec: number, my = 0): void => {
  for (let t = 0; t < sec; t += DT) w.update(DT, 0, my, false);
};
/** Every opening nailed shut, by standing inside at each in turn. */
const shutAll: Step = { kind: 'work', goal: 'Shut', label: 'Boards', at: [[13, 9.2], [7, 12.6], [19, 11.4], [19, 18], [10.4, 20.3]], sec: 0.5, prop: 'board', shuts: HOUSE_OPENINGS.map((_, n) => n) };
const nail = (w: FootWorld): void => {
  const i = w.tasks.i;
  HOUSE_OPENINGS.forEach((_, n) => {
    if (w.tasks.i !== i) return;
    [w.x, w.y] = w.tasks.at[i]![n]!;
    wait(w, 0.6);
  });
};
const way = (w: FootWorld, x: number, y: number): number => {
  const f = new Field(w.width, w.depth);
  f.survey(w);
  f.from(w.x, w.y);
  return f.dist(x, y);
};
const HOLD: Step = { kind: 'hold', goal: 'Hold', label: 'Hold', at: [13, 14], r: 8, sec: 60 };

describe('a house to hold', () => {
  it('is shut once every opening is boarded, and he is left on the inside', () => {
    const w = new FootWorld(3, house([shutAll, HOLD]));
    nail(w);
    expect(w.tasks.i).toBe(1);
    expect(w.tasks.boards.every((b) => b.up)).toBe(true);
    expect(way(w, 13, 11)).toBeLessThan(40);
    expect(way(w, 13, 2)).toBe(Infinity);
  });

  it('is not walked through where a wall is thin: the way there is measured on his own side', () => {
    const w = new FootWorld(3, house([shutAll, HOLD]));
    nail(w);
    // Pressed against the inside of the front wall, then the outside.
    w.x = 9;
    w.y = 8.47;
    expect(way(w, 13, 2)).toBe(Infinity);
    w.y = 7.53;
    expect(way(w, 13, 11)).toBe(Infinity);
  });

  it('gives way to enough of them, and is mended from the inside only', () => {
    const w = new FootWorld(3, house([shutAll, HOLD]));
    w.assist = true;
    nail(w);
    const b = w.tasks.boards[0]!;
    b.k = 0.3;
    const front = HOUSE_OPENINGS[0]!;
    w.x = front.x;
    w.y = front.y + 0.8;
    wait(w, 1);
    expect(b.k).toBeGreaterThan(0.3 + BOARD.mend * 0.8);
    // Broken, it stands in nobody's way, and from the yard it can't be put back up.
    b.k = 0;
    const n = w.things.findIndex((t) => t.kind === 'board' && t.x === b.x && t.y === b.y);
    w.things.splice(n, 1);
    w.y = front.y - 0.8;
    wait(w, 1);
    expect(b.k).toBe(0);
    w.y = front.y + 0.8;
    wait(w, 1);
    expect(b.k).toBeGreaterThan(0.2);
    expect(way(w, 13, 2)).toBe(Infinity);
  });

  it('is opened again when the next thing to do, or the way out, is on the other side', () => {
    const w = new FootWorld(3, house([shutAll, { kind: 'reach', goal: 'Out', label: 'Yard', at: [[13, 4]] }]));
    let heard = 0;
    const i = w.tasks.i;
    HOUSE_OPENINGS.forEach((_, n) => {
      [w.x, w.y] = w.tasks.at[i]![n]!;
      for (let t = 0; t < 0.6; t += DT) {
        w.update(DT, 0, 0, false);
        if (w.tasks.events.unbar) heard++;
        w.clearEvents();
      }
    });
    expect(w.tasks.i).toBe(1);
    expect(heard).toBe(1);
    expect(way(w, 13, 4)).toBeLessThan(60);
  });
});

describe('the dead who hear, wait and pass', () => {
  it('wakes everyone when a step says so, and sends them to Raj', () => {
    const w = new FootWorld(3, yard([
      { kind: 'reach', goal: 'Go', label: 'Way', at: [[14, 5]] },
      { kind: 'clear', goal: 'All of them', label: 'Left', n: 3, wakes: true },
    ], { sleepers: [{ type: 'walker', at: [6, 26] }, { type: 'walker', at: [14, 28] }, { type: 'walker', at: [22, 26] }] }));
    w.assist = true;
    expect(w.zombies.filter((z) => z.asleep).length).toBe(3);
    w.x = 14;
    w.y = 5;
    wait(w, 0.2);
    expect(w.zombies.filter((z) => z.asleep).length).toBe(0);
    const far = Math.min(...w.zombies.filter((z) => z.active).map((z) => Math.hypot(z.x - w.x, z.y - w.y)));
    wait(w, 4);
    expect(Math.min(...w.zombies.filter((z) => z.active).map((z) => Math.hypot(z.x - w.x, z.y - w.y)))).toBeLessThan(far - 1.5);
  });

  it('lets a procession go by, which then stands asleep where it was going', () => {
    const w = new FootWorld(3, yard([{ kind: 'hold', goal: 'Not a sound', label: 'Silence', at: [22, 6], r: 3, sec: 90, hush: true, rise: [{ type: 'walker', n: 3, from: 'left', by: [6, 24] }] }]));
    w.x = 22;
    w.y = 6;
    wait(w, 40);
    const all = w.zombies.filter((z) => z.active);
    expect(all.length).toBe(3);
    for (const z of all) {
      expect(z.asleep).toBe(true);
      expect(Math.hypot(z.x - 6, z.y - 24)).toBeLessThan(4.5);
    }
  });

  it('keeps a sound far off going until it is told to stop, and pulls nobody with it', () => {
    const w = new FootWorld(3, yard([
      { kind: 'reach', goal: 'Listen', label: 'Way', at: [[14, 5]], lure: { kind: 'speaker', at: [14, 32] } },
      { kind: 'reach', goal: 'On', label: 'Way', at: [[14, 12]] },
      { kind: 'reach', goal: 'Quiet', label: 'Way', at: [[14, 20]], lure: 'stop' },
    ]));
    expect(w.tasks.lure.t).toBe(Infinity);
    expect(w.tasks.lure.range).toBe(0);
    w.x = 14;
    w.y = 5;
    wait(w, 0.1);
    expect(w.tasks.lure.t).toBe(Infinity);
    w.y = 12;
    wait(w, 0.1);
    expect(w.tasks.i).toBe(2);
    expect(w.tasks.lure.t).toBeLessThanOrEqual(0);
  });

  it('has somebody on the tower who picks off one that is not already on him', () => {
    const w = new FootWorld(3, yard([{ kind: 'hold', goal: 'Hold', label: 'Dawn', at: [14, 12], r: 6, sec: 60, cover: { every: 2, from: [14, 30] }, draws: { every: 2, cap: 4 } }]));
    w.assist = true;
    w.x = 14;
    w.y = 12;
    let shots = 0;
    for (let t = 0; t < 30; t += DT) {
      w.update(DT, 0, 0, false);
      if (w.tasks.events.shot) {
        shots++;
        expect(Math.hypot(w.tasks.events.x - w.x, w.tasks.events.y - w.y)).toBeGreaterThan(2);
      }
      w.clearEvents();
    }
    expect(shots).toBeGreaterThan(3);
  });
});
