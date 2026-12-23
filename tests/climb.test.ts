import { describe, expect, it } from 'vitest';
import { around, Climb, deckHalf, DECKS, DISH, GAP, LADDERS, LINEMAN, TOP, towerHalf } from '../src/systems/climb';

const DT = 1 / 60;

/** Plays the climb: up all the way, still in a gust, a jump at the gap, a fight on the ladder, the dish by its signal. */
function play(c: Climb, o: { minds?: boolean; seconds?: number } = {}): { secs: number; seen: Set<string> } {
  const seen = new Set<string>();
  let best = 0;
  let way = 1;
  let n = 0;
  for (; n < (o.seconds ?? 400) / DT && c.mode !== 'done'; n++) {
    let x = 0;
    let y = 1;
    let act = false;
    if (o.minds !== false && c.gust !== 'none') y = 0;
    if (c.mode === 'grab') act = n % 14 === 0;
    if (c.mode === 'deck' && c.deck === GAP.deck) act = n % 20 === 0;
    if (c.working) y = 0;
    if (c.mode === 'dish') {
      y = 0;
      // Sweep right until it is strong, then let go.
      best = Math.max(best, c.signal);
      x = c.signal > 0.86 ? 0 : way;
    }
    c.step(DT, x, y, act);
    for (const [k, v] of Object.entries(c.events)) if (v === true || (typeof v === 'number' && v >= 0)) seen.add(k);
    c.clearEvents();
  }
  way = -way;
  return { secs: n * DT, seen };
}

describe('the relay tower', () => {
  it('narrows as it rises, and is a real height', () => {
    expect(TOP).toBeGreaterThan(65);
    for (let y = 1; y <= TOP; y++) expect(towerHalf(y)).toBeLessThan(towerHalf(y - 1));
    expect(LADDERS).toHaveLength(DECKS.length - 1);
  });

  it('goes round its sides without a jump at the corners', () => {
    for (let u = -0.4; u < 5; u += 0.01) {
      const [a, b] = [around(u, 3), around(u + 0.01, 3)];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.07);
      expect(Math.max(Math.abs(a.x), Math.abs(a.z))).toBeCloseTo(3);
    }
    // To the right, seen from outside: from the first side towards +x.
    expect(around(0.2, 3).x).toBeGreaterThan(0);
  });

  it('can be climbed by holding up, in a couple of minutes, through everything on the way', () => {
    const c = new Climb();
    const { secs, seen } = play(c);
    expect(c.mode).toBe('done');
    expect(secs).toBeGreaterThan(60);
    expect(secs).toBeLessThan(150);
    for (const e of ['rung', 'step', 'deck', 'tick', 'fixed', 'warn', 'blow', 'grab', 'shaken', 'leap', 'land', 'edge', 'locked']) expect(seen, e).toContain(e);
    expect(seen).not.toContain('slip');
    expect(c.hp).toBe(100);
    expect(c.fixed).toBe(3);
  });

  it('pulls him off the ladder if he climbs through a gust, and never kills him', () => {
    const c = new Climb();
    const { seen } = play(c, { minds: false });
    expect(seen).toContain('slip');
    expect(c.hp).toBeGreaterThanOrEqual(10);
    expect(c.hp).toBeLessThan(100);
    expect(c.mode).toBe('done');
  });

  it('is kinder with assist on', () => {
    const c = new Climb();
    c.assist = true;
    const { seen } = play(c, { minds: false });
    expect(seen).not.toContain('slip');
    expect(c.mode).toBe('done');
  });

  it('does not let him past a dead box', () => {
    const c = new Climb();
    while (c.deck < 2) c.step(DT, 0, c.gust === 'none' ? 1 : 0, false);
    // Straight past it to the ladder.
    c.clearEvents();
    let told = false;
    for (let i = 0; i < 600; i++) {
      c.step(DT, c.u < LADDERS[2] - 0.01 ? 1 : 0, c.u < LADDERS[2] - 0.01 ? 0 : 1, false);
      told ||= c.events.blocked;
      if (told) break;
    }
    expect(told).toBe(true);
    expect(c.deck).toBe(2);
    expect(c.y).toBe(DECKS[2]);
  });

  it('stops at the gap until he jumps', () => {
    const c = new Climb();
    c.relays[0]!.k = 1;
    c.deck = GAP.deck;
    c.y = DECKS[GAP.deck];
    c.u = GAP.from - 0.1;
    for (let i = 0; i < 200; i++) c.step(DT, 1, 0, false);
    expect(c.u).toBeLessThan(GAP.from);
    c.step(DT, 1, 0, true);
    expect(c.mode).toBe('leap');
    for (let i = 0; i < 60; i++) c.step(DT, 1, 0, false);
    expect(c.u).toBeGreaterThan(GAP.to);
  });

  it('holds him by the leg until it has been hit enough', () => {
    const c = new Climb();
    c.deck = LINEMAN.ladder;
    c.mode = 'ladder';
    c.y = LINEMAN.y - 0.2;
    for (let i = 0; i < 240; i++) c.step(DT, 0, 1, false);
    expect(c.mode).toBe('grab');
    expect(c.y).toBe(LINEMAN.y);
    for (let i = 0; i < LINEMAN.pulls; i++) c.step(DT, 0, 0, true);
    expect(c.mode).toBe('ladder');
    for (let i = 0; i < 60; i++) c.step(DT, 0, 1, false);
    expect(c.y).toBeGreaterThan(LINEMAN.y);
  });

  it('only locks the dish on the real signal, not its echo', () => {
    const c = new Climb();
    c.mode = 'dish';
    c.deck = 5;
    c.dish = DISH.ghost;
    for (let i = 0; i < 300; i++) c.step(DT, 0, 0, false);
    expect(c.mode).toBe('dish');
    c.dish = DISH.best + 0.03;
    for (let i = 0; i < 120; i++) c.step(DT, 0, 0, false);
    expect(c.mode).toBe('done');
  });

  it('always says what to do', () => {
    const c = new Climb();
    const goals = new Set<string>();
    for (let i = 0; i < 9000 && c.mode !== 'done'; i++) {
      goals.add(c.goal());
      expect(c.goal().length).toBeLessThan(112);
      c.step(DT, c.mode === 'dish' && c.signal < 0.86 ? 1 : 0, c.mode === 'dish' || c.gust !== 'none' || c.working ? 0 : 1, i % 15 === 0);
    }
    expect(goals.size).toBe(7);
    expect(deckHalf(5)).toBeGreaterThan(towerHalf(TOP));
  });
});
