import { describe, expect, it } from 'vitest';
import { GUARD_AT, LEASH, Sheru, type SheruState, type SheruZombie, type Smell } from '../src/systems/sheru';

const DT = 1 / 60;
const wall = { x0: 9, x1: 10, y0: 4, y1: 16 };
const world = {
  width: 24, depth: 34,
  blocked: (x: number, y: number, r: number) => x > wall.x0 - r && x < wall.x1 + r && y > wall.y0 - r && y < wall.y1 + r,
};
const raj = (x = 5, y = 3) => ({ x, y, alive: true, facing: Math.PI / 2, moving: false });
const zombie = (x: number, y: number, o: Partial<SheruZombie> = {}): SheruZombie => ({ x, y, active: true, down: 0, lunge: 0, seen: false, fast: false, ...o });
const smells: Smell[] = [
  { x: 3, y: 8, kind: 'crate', active: true }, { x: 6.5, y: 12, kind: 'post', active: true }, { x: 2, y: 16, kind: 'post', active: true }, { x: 6, y: 20, kind: 'post', active: true },
];

/** Walks Raj up and down on one side of the wall for a while. */
function stroll(s: Sheru, r: ReturnType<typeof raj>, seconds: number, each?: () => void): Set<SheruState> {
  const seen = new Set<SheruState>();
  let dir = 1;
  for (let t = 0; t < seconds; t += DT) {
    r.moving = true;
    r.facing = (dir * Math.PI) / 2;
    r.y += dir * 2.6 * DT;
    if (r.y > 28 || r.y < 2) dir = -dir;
    s.update(DT, world, r, [], smells);
    seen.add(s.state);
    each?.();
  }
  return seen;
}

describe('Sheru has a mind of his own', () => {
  it('does more than follow on a quiet walk, but never strays far, and never through a wall', () => {
    const s = new Sheru();
    const r = raj();
    s.reset(world, r, 5);
    let ahead = 0;
    let far = 0;
    const seen = stroll(s, r, 120, () => {
      expect(world.blocked(s.x, s.y, 0.2)).toBe(false);
      const d = Math.hypot(s.x - r.x, s.y - r.y);
      far = Math.max(far, d);
      if ((s.y - r.y) * Math.sin(r.facing) > 1.5) ahead += DT;
    });
    expect(seen.has('scout')).toBe(true);
    expect(seen.has('sniff') || seen.has('mark') || seen.has('find')).toBe(true);
    expect(ahead).toBeGreaterThan(8);
    expect(far).toBeLessThan(LEASH + 3);
  });

  it('shows Raj a crate nobody has searched, sits, and in the end lies down', () => {
    const s = new Sheru();
    const r = raj();
    s.reset(world, r, 2);
    const seen = new Set<SheruState>();
    let found = false;
    for (let t = 0; t < 60; t += DT) {
      // Raj looks at it after a while.
      if (t > 25) smells[0]!.active = false;
      s.update(DT, world, r, [], smells);
      seen.add(s.state);
      if (s.calls.some((c) => c.kind === 'find')) found = true;
    }
    smells[0]!.active = true;
    expect(found).toBe(true);
    expect(seen.has('sit')).toBe(true);
    expect(seen.has('lie')).toBe(true);
  });

  it('growls at the dead behind a wall before they have noticed anyone, looking that way', () => {
    const s = new Sheru();
    const r = raj(6, 10);
    s.reset(world, r, 3);
    const z = zombie(14, 11);
    let growled = false;
    for (let t = 0; t < 1.2; t += DT) {
      s.update(DT, world, r, [z], smells);
      growled ||= s.calls.some((c) => c.kind === 'growl');
    }
    expect(growled).toBe(true);
    expect(s.state).toBe('warn');
    expect(Math.abs(Math.atan2(z.y - s.y, z.x - s.x) - s.look)).toBeLessThan(0.01);
  });

  it('stands between Raj and a zombie close by, then shakes it off and goes back to him', () => {
    const s = new Sheru();
    const r = raj(5, 20);
    s.reset(world, r, 3);
    const z = zombie(5, 20 + GUARD_AT - 1.5, { seen: true });
    for (let t = 0; t < 2.5; t += DT) s.update(DT, world, r, [z], smells);
    expect(s.state).toBe('guard');
    expect(s.y).toBeGreaterThan(r.y + 0.4);
    expect(s.y).toBeLessThan(z.y);
    z.active = false;
    s.update(DT, world, r, [z], smells);
    expect(s.shake).toBeGreaterThan(0);
    expect(s.state).not.toBe('guard');
  });

  it('cowers at a shot and comes in close afterwards', () => {
    const s = new Sheru();
    const r = raj();
    s.reset(world, r, 4);
    s.startle();
    s.update(DT, world, r, [], []);
    expect(s.state).toBe('cower');
    for (let t = 0; t < 4; t += DT) s.update(DT, world, r, [], []);
    expect(s.state).not.toBe('cower');
    expect(Math.hypot(s.x - r.x, s.y - r.y)).toBeLessThan(3);
  });
});
