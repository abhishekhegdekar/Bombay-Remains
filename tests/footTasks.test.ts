import { describe, expect, it } from 'vitest';
import { FootWorld, type FootLevel } from '../src/systems/foot';
import { CARRY_PACE, Field, FootTasks, type Step } from '../src/systems/footTasks';

const yard = (tasks: Step[], more: Partial<FootLevel> = {}): FootLevel => ({
  layout: 'camp', width: 28, depth: 34, goal: 0, supplies: [], zombies: {}, crates: 0, tasks, ...more,
});
const DT = 1 / 60;
/** Walks Raj to a point, giving up after `sec`. */
const go = (w: FootWorld, x: number, y: number, near = 0.5, sec = 30, push = 1): boolean => {
  const f = new Field(w.width, w.depth);
  f.survey(w);
  f.from(x, y);
  const d = { x: 0, y: 0 };
  for (let t = 0; t < sec; t += DT) {
    if (Math.hypot(x - w.x, y - w.y) < near) return true;
    if (!f.lead(w.x, w.y, d) || Math.hypot(x - w.x, y - w.y) < 0.9) {
      const l = Math.hypot(x - w.x, y - w.y) || 1;
      d.x = (x - w.x) / l;
      d.y = (y - w.y) / l;
    }
    w.update(DT, d.x * push, d.y * push, false);
  }
  return false;
};
const wait = (w: FootWorld, sec: number): void => {
  for (let t = 0; t < sec; t += DT) w.update(DT, 0, 0, false);
};
const spot = (w: FootWorld, n = 0): [number, number] => w.tasks.at[w.tasks.i]![n]!;

describe('missions on foot', () => {
  it('opens the way out only after the last step', () => {
    const w = new FootWorld(3, yard([
      { kind: 'reach', goal: 'Go', label: 'Way', at: [[14, 12]] },
      { kind: 'work', goal: 'Fix', label: 'Fuses', at: [[8, 20], [20, 20]], sec: 2, prop: 'fuse' },
    ]));
    expect(w.exitOpen).toBe(false);
    expect(go(w, ...spot(w), 1)).toBe(true);
    wait(w, 0.1);
    expect(w.tasks.i).toBe(1);
    expect(w.tasks.count()).toBe('0 / 2');
    for (const n of [0, 1]) {
      const p = w.tasks.at[1]![n]!;
      go(w, p[0], p[1], 1.2);
      wait(w, 2.2);
    }
    expect(w.tasks.over).toBe(true);
    expect(w.exitOpen).toBe(true);
    expect(w.target()!.y).toBe(0);
  });

  it('keeps the progress of work he breaks off', () => {
    const w = new FootWorld(3, yard([{ kind: 'work', goal: 'Fix', label: 'Fuse', at: [[14, 12]], sec: 4, prop: 'fuse' }]));
    const p = spot(w);
    go(w, p[0], p[1], 1.2);
    wait(w, 2);
    const k = w.tasks.k[0]!;
    expect(k).toBeGreaterThan(0.4);
    go(w, 14, 5);
    wait(w, 1);
    expect(w.tasks.k[0]).toBeLessThan(k + 0.2);
    expect(w.tasks.k[0]).toBeGreaterThanOrEqual(k);
  });

  it('carries slowly, puts the load down to swing, and picks it up again', () => {
    const w = new FootWorld(3, yard([{ kind: 'carry', goal: 'Carry', label: 'Cans', from: [[14, 14]], to: [14, 4], prop: 'can' }]));
    const p = spot(w);
    expect(go(w, p[0], p[1], 0.6)).toBe(true);
    wait(w, 0.7);
    expect(w.tasks.held).toBe(0);
    const y0 = w.y;
    for (let t = 0; t < 0.5; t += DT) w.update(DT, 0, -1, false);
    expect((y0 - w.y) / 0.5).toBeCloseTo(4.3 * CARRY_PACE, 0);
    w.update(DT, 0, 0, true);
    expect(w.tasks.held).toBe(-1);
    expect(w.tasks.events.drop).toBe(true);
    expect(w.events.swing).toBe(true);
    wait(w, 2);
    expect(w.tasks.held).toBe(0);
    const to = w.tasks.to[0]!;
    go(w, to[0], to[1], 1.2);
    expect(w.tasks.over).toBe(true);
  });

  it('walks somebody out, who hides while the dead are near', () => {
    const w = new FootWorld(3, yard([{ kind: 'escort', goal: 'Help', label: 'Asha', at: [14, 16], to: [14, 3], who: { name: 'Asha', look: 'woman' } }]));
    const p = spot(w);
    go(w, p[0], p[1], 1.2);
    wait(w, 0.2);
    expect(w.tasks.person!.state).toBe('walking');
    const b = w.tasks.person!.brain;
    w.zombies.push({ active: true, type: 'walker', x: b.x + 2, y: b.y, hp: 2, facing: 0, lunge: 0, stagger: 9, down: 0, fall: 1, hunt: 0, lastX: 0, lastY: 0, seen: true, wanderA: 0, wanderT: 1, variant: 0 });
    wait(w, 0.1);
    expect(w.tasks.person!.state).toBe('afraid');
    w.zombies.length = 0;
    wait(w, 0.1);
    const to = w.tasks.to[0]!;
    go(w, to[0], to[1], 0.8);
    wait(w, 4);
    expect(w.tasks.over).toBe(true);
  });

  it('counts a hold down only while he stays by it, and lets them come', () => {
    const w = new FootWorld(3, yard([{ kind: 'hold', goal: 'Hold', label: 'Dawn', at: [14, 12], r: 4, sec: 20, draws: { every: 1, cap: 3 } }]));
    w.assist = true;
    wait(w, 1);
    expect(w.tasks.count()).toBe('0:20');
    go(w, ...spot(w), 2);
    for (let t = 0; t < 5; t += DT) w.update(DT, 0, 0, true);
    expect(w.tasks.k[0]).toBeGreaterThan(0.15);
    const up = w.zombies.filter((z) => z.active && z.down === 0);
    expect(up.length).toBeGreaterThan(0);
    expect(up.length).toBeLessThanOrEqual(3);
  });

  it('wakes sleepers to running feet, not to soft ones', () => {
    for (const [push, awake] of [[1, true], [0.5, false]] as const) {
      const w = new FootWorld(5, yard([{ kind: 'reach', goal: 'Past them', label: 'Way', at: [[14, 20]] }], { sleepers: [{ type: 'walker', at: [16, 9] }] }));
      const z = w.zombies.find((q) => q.asleep)!;
      z.x = 15.9;
      z.y = 9;
      for (let t = 0; t < 6 && w.y < 14; t += DT) w.update(DT, 0, push, false);
      expect(!z.asleep).toBe(awake);
    }
  });

  it('pulls them to a bell, and leaves them there while it rings', () => {
    const w = new FootWorld(3, yard([
      { kind: 'work', goal: 'Ring', label: 'Bell', at: [[4, 28]], sec: 1, prop: 'bell', rings: { sec: 45, range: 40 } },
      { kind: 'reach', goal: 'Go', label: 'Gate', at: [[14, 5]] },
    ], { zombies: { walker: 4 } }));
    w.assist = true;
    const p = spot(w);
    w.x = p[0] + 0.9;
    w.y = p[1];
    wait(w, 1.2);
    expect(w.tasks.lure.t).toBeGreaterThan(15);
    w.x = 20;
    w.y = 4;
    wait(w, 32);
    const near = w.zombies.filter((z) => z.active && Math.hypot(z.x - p[0], z.y - p[1]) < 5);
    expect(near.length).toBe(4);
  });

  it('ends a clear when nobody is left to put down', () => {
    const w = new FootWorld(3, yard([{ kind: 'clear', goal: 'Clear', label: 'Left', n: 50, rise: [{ type: 'walker', n: 2 }] }]));
    wait(w, 0.2);
    expect(w.tasks.over).toBe(false);
    for (const z of w.zombies) z.active = false;
    wait(w, 0.6);
    expect(w.tasks.over).toBe(true);
  });

  it('starts again at the step he got to, with what he had found', () => {
    const lv = yard([
      { kind: 'find', goal: 'Find', label: 'Cans', n: 2 },
      { kind: 'carry', goal: 'Carry', label: 'Cans', from: [[14, 20], [16, 20]], to: [14, 8], prop: 'can' },
      { kind: 'work', goal: 'Fix', label: 'Fuse', at: [[20, 25]], sec: 2, prop: 'fuse' },
    ], { goal: 3, supplies: ['fuel', 'fuel', 'fuel'], crates: 6, zombies: { walker: 6 } });
    const w = new FootWorld(9, lv);
    w.reset(10, lv, 2);
    expect(w.found).toBe(2);
    expect(w.tasks.step!.kind).toBe('work');
    expect(Math.hypot(w.x - w.tasks.to[1]![0], w.y - w.tasks.to[1]![1])).toBeLessThan(1.5);
    for (const z of w.zombies) if (z.active) expect(Math.hypot(z.x - w.x, z.y - w.y)).toBeGreaterThan(4);
  });

  it('keeps sending them in, however hard the last ones were hit', () => {
    const w = new FootWorld(3, yard([{ kind: 'clear', goal: 'Clear', label: 'Left', n: 12, draws: { every: 0.2, cap: 3, total: 12 } }]));
    for (let t = 0; t < 20 && !w.tasks.over; t += DT) {
      for (const z of w.zombies) if (z.active) {
        // One blow too many: a health of just -1 used to be taken for one lying in wait.
        z.active = false;
        z.hp = -1;
        w.kills++;
      }
      w.update(DT, 0, 0, false);
    }
    expect(w.tasks.over).toBe(true);
  });

  it('has a slot for everyone a step calls in', () => {
    expect(FootTasks.pool([
      { kind: 'clear', goal: '', label: '', n: 3, rise: [{ type: 'walker', n: 3 }, { type: 'brute' }], draws: { every: 1, cap: 4 } },
      { kind: 'reach', goal: '', label: '', at: [[1, 1]] },
    ])).toBe(8);
  });

  it('goes on from the middle of a step after the phone has closed the game', () => {
    const level = yard([
      { kind: 'reach', goal: 'Go', label: 'Way', at: [[14, 12]] },
      { kind: 'work', goal: 'Fix', label: 'Fuses', at: [[8, 20], [20, 20]], sec: 2, prop: 'fuse' },
      { kind: 'carry', goal: 'Bring', label: 'Cans', from: [[8, 24], [20, 24]], to: [14, 8], prop: 'can' },
    ]);
    const w = new FootWorld(3, level);
    go(w, ...spot(w), 1);
    wait(w, 0.1);
    go(w, ...spot(w), 1);
    wait(w, 2.4);
    expect(w.tasks.did).toBe(1);
    const mid = JSON.parse(JSON.stringify(w.tasks.mid())) as ReturnType<typeof w.tasks.mid>;
    const back = new FootWorld(3, level);
    back.reset(3, level, 0, mid);
    expect([back.tasks.i, back.tasks.did, back.tasks.over]).toEqual([1, 1, false]);
    expect(Math.hypot(back.x - w.x, back.y - w.y)).toBeLessThan(1);
    go(back, ...spot(back, 1), 1);
    wait(back, 2.4);
    expect(back.tasks.i).toBe(2);
  });

  it('keeps a shutter in the way until it has been cranked up', () => {
    const w = new FootWorld(3, yard([
      { kind: 'work', goal: 'Crank', label: 'Shutter', at: [[20, 9]], sec: 4, prop: 'crank', moves: { kind: 'shutter', at: [14, 11], wide: 28, high: 2.9, bars: true } },
      { kind: 'reach', goal: 'Go', label: 'Way', at: [[14, 16]] },
    ]));
    const through = (): boolean => !w.blocked(14, 11, 0.3);
    expect(through()).toBe(false);
    expect(w.tasks.liftK(w.tasks.lifts[0]!)).toBe(0);
    go(w, ...spot(w), 1);
    wait(w, 1);
    expect(w.tasks.liftK(w.tasks.lifts[0]!)).toBeGreaterThan(0.1);
    expect(through()).toBe(false);
    wait(w, 3.4);
    expect(through()).toBe(true);
    expect(w.tasks.i).toBe(1);
    // A second go at it from there finds it up.
    w.reset(3, w.level, 1);
    expect(through()).toBe(true);
  });
});
