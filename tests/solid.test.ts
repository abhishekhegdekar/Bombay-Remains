import { describe, expect, it } from 'vitest';
import * as campaign from '../src/data/campaign';
import * as quests from '../src/data/quests';
import { FootWorld, type FootLevel } from '../src/systems/foot';

const DT = 1 / 60;
const RAJ = 0.32;

/** Every on-foot level in the game, once each. */
const levels = (): FootLevel[] => {
  const out = new Set<FootLevel>();
  const look = (v: unknown, deep = 0): void => {
    if (!v || typeof v !== 'object' || deep > 5) return;
    const o = v as Record<string, unknown>;
    if (typeof o.layout === 'string' && typeof o.width === 'number') {
      out.add(o as unknown as FootLevel);
      return;
    }
    for (const k of Object.values(o)) look(k, deep + 1);
  };
  look(Object.values(campaign));
  look(Object.values(quests));
  return [...out];
};

/** Everywhere Raj can walk to from where he starts, on a 0.2 m grid. */
function reach(w: FootWorld): (x: number, y: number, near: number) => boolean {
  const S = 0.2;
  const nx = Math.ceil(w.level.width / S) + 1;
  const ny = Math.ceil(w.level.depth / S) + 1;
  const seen = new Uint8Array(nx * ny);
  const free = (i: number, j: number): boolean => {
    const x = i * S;
    const y = j * S;
    return x >= RAJ && y >= RAJ && x <= w.level.width - RAJ && y <= w.level.depth - RAJ && !w.blocked(x, y, RAJ);
  };
  const at: number[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (Math.hypot(i * S - w.x, j * S - w.y) < 0.3 && free(i, j)) {
    seen[i + j * nx] = 1;
    at.push(i + j * nx);
  }
  while (at.length) {
    const c = at.pop()!;
    const i = c % nx;
    const j = (c - i) / nx;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n = i + a + (j + b) * nx;
      if (i + a < 0 || j + b < 0 || i + a >= nx || j + b >= ny || seen[n] || !free(i + a, j + b)) continue;
      seen[n] = 1;
      at.push(n);
    }
  }
  return (x, y, near) => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (seen[i + j * nx] && Math.hypot(i * S - x, j * S - y) < near) return true;
    return false;
  };
}

describe('boxes on the floor', () => {
  it('finds the levels', () => expect(levels().length).toBeGreaterThan(12));

  it('are in nobody\'s way: every crate and the way out can be reached, whatever the layout', () => {
    const bad: string[] = [];
    for (const level of levels()) for (let seed = 1; seed <= 12; seed++) {
      const w = new FootWorld(seed, level);
      if (w.blocked(w.x, w.y, RAJ)) bad.push(`${level.layout} ${seed}: Raj starts in something`);
      // (What is behind a shutter is for when it has been cranked up.)
      w.things.splice(0, w.things.length, ...w.things.filter((t) => t.kind !== 'shutter'));
      const can = reach(w);
      w.crates.forEach((c, i) => {
        if (!can(c.x, c.y, 1.05)) bad.push(`${level.layout} ${seed}: crate ${i} (${c.kind}) at ${c.x.toFixed(1)}, ${c.y.toFixed(1)}`);
      });
      if (!can(level.width / 2, level.exitBack ? level.depth - 0.5 : 0.5, 1.6)) bad.push(`${level.layout} ${seed}: the way out`);
      for (const z of w.zombies) if (z.active && w.things.some((t) => Math.hypot(t.x - z.x, t.y - z.y) < 0.5)) bad.push(`${level.layout} ${seed}: a zombie in a box`);
    }
    expect(bad).toEqual([]);
  }, 30_000);

  it('stop Raj walking through them, but not a swing, a look or a shot', () => {
    const w = new FootWorld(3, campaign.FLAT);
    const c = w.crates[1]!;
    w.x = c.x - 2;
    w.y = c.y;
    expect(w.clearLine(c.x - 1.5, c.y, c.x + 1.5, c.y)).toBe(true);
    for (let i = 0; i < 180; i++) {
      w.update(DT, 1, 0, false);
      const dx = Math.max(0, Math.abs(w.x - c.x) - 0.42);
      const dy = Math.max(0, Math.abs(w.y - c.y) - 0.32);
      expect(Math.hypot(dx, dy)).toBeGreaterThan(RAJ - 0.01);
    }
    // Close enough to search it on the way.
    expect(c.active).toBe(false);
  });

  it('are walked round when he clips a corner', () => {
    const w = new FootWorld(3, campaign.FLAT);
    const c = w.crates[1]!;
    w.x = c.x - 1.5;
    w.y = c.y - 0.45;
    for (let i = 0; i < 60; i++) w.update(DT, 1, 0, false);
    expect(w.x).toBeGreaterThan(c.x + 0.8);
  });
});
