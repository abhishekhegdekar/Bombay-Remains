import { describe, expect, it } from 'vitest';
import { FootWorld, STAMINA, WEAPONS, ZOMBIES, type ZombieType } from '../src/systems/foot';

const STEP = 1 / 60;

/** One zombie of a type right in front of Raj, with lots of hp so it survives to be measured. It has seen him: a blow it does not see coming counts for more (hunt.test.ts). */
function dummy(type: ZombieType = 'brute', hp = 99): FootWorld {
  const w = new FootWorld(1);
  for (const z of w.zombies) z.active = false;
  const z = w.zombies[0]!;
  Object.assign(z, { active: true, type, x: w.x, y: w.y + 0.6 + ZOMBIES[type].radius, hp, down: 0, lunge: 0, stagger: 0, seen: true, aware: 1, hunt: 99 });
  w.facing = Math.PI / 2;
  return w;
}

/** Swings once and returns the damage dealt. Keeps the target in reach. */
function swing(w: FootWorld, opts: { dodge?: boolean } = {}): number {
  const z = w.zombies[0]!;
  z.x = w.x;
  z.y = w.y + 0.6 + ZOMBIES[z.type].radius;
  const before = z.hp;
  w.update(STEP, 0, 0, true, opts.dodge ?? false);
  w.clearEvents();
  return before - z.hp;
}

const wait = (w: FootWorld, s: number): void => {
  for (let t = 0; t < s; t += STEP) {
    w.update(STEP, 0, 0, false);
    w.clearEvents();
  }
};

describe('stamina', () => {
  it('swings spend it and it refills after a breather', () => {
    const w = dummy();
    swing(w);
    expect(w.stamina).toBeCloseTo(1 - WEAPONS.bat.stamina, 2);
    wait(w, 4);
    expect(w.stamina).toBe(1);
  });

  it('button-mashing runs out of breath: weaker, slower swings', () => {
    const w = dummy();
    w.weapon = 'axe';
    let fresh = 0;
    let tiredHits = 0;
    let tired = 0;
    for (let i = 0; i < 60 * 6; i++) {
      const z = w.zombies[0]!;
      z.x = w.x;
      z.y = w.y + 0.6 + ZOMBIES.brute.radius;
      const hp = z.hp;
      w.update(STEP, 0, 0, true);
      const d = hp - z.hp;
      if (d > 0) {
        if (w.events.tired) {
          tired = d;
          tiredHits++;
        } else fresh = Math.max(fresh, d);
      }
      w.clearEvents();
    }
    expect(fresh).toBe(WEAPONS.axe.damage);
    expect(tiredHits).toBeGreaterThan(0);
    expect(tired).toBeLessThan(fresh);
  });

  it('a dodge needs breath', () => {
    const w = dummy();
    w.stamina = 0.1;
    w.update(STEP, 0, 0, false, true);
    expect(w.events.dodge).toBe(false);
    expect(w.events.tired).toBe(true);
  });
});

describe('counters and combos', () => {
  it('a swing straight out of a dodge does double damage', () => {
    const w = dummy();
    // Dodge, then swing while the hop is still going.
    w.update(STEP, 0, 0, false, true);
    w.clearEvents();
    const d = swing(w);
    expect(d).toBe(WEAPONS.bat.damage * 2);
  });

  it('a late swing after a dodge is a normal hit', () => {
    const w = dummy();
    w.update(STEP, 0, 0, false, true);
    w.clearEvents();
    wait(w, STAMINA.counterWindow + 0.5);
    expect(swing(w)).toBe(WEAPONS.bat.damage);
  });

  it('every third quick machete hit is a heavy cut', () => {
    const w = dummy();
    w.weapon = 'machete';
    const hits: number[] = [];
    for (let i = 0; i < 3; i++) {
      hits.push(swing(w));
      wait(w, WEAPONS.machete.cooldown);
    }
    expect(hits).toEqual([2, 2, 2 + WEAPONS.machete.comboBonus]);
  });

  it('the bat knocks a zombie further back than the machete', () => {
    const push = (weapon: 'bat' | 'machete'): number => {
      const w = dummy('walker');
      w.weapon = weapon;
      const z = w.zombies[0]!;
      const y0 = w.y + 0.6 + ZOMBIES.walker.radius;
      z.y = y0;
      w.update(STEP, 0, 0, true);
      return z.y - y0;
    };
    expect(push('bat')).toBeGreaterThan(push('machete'));
  });
});

describe('crawlers', () => {
  it('are slow and go down in one hit', () => {
    expect(ZOMBIES.crawler.speed).toBeLessThan(ZOMBIES.walker.speed);
    const w = dummy('crawler', ZOMBIES.crawler.hp);
    swing(w);
    expect(w.zombies[0]!.down).toBeGreaterThan(0);
  });
});
