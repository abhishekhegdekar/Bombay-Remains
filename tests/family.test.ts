import { describe, expect, it } from 'vitest';
import { FootWorld, type FootLevel } from '../src/systems/foot';
import { APARTMENT, STAIRWELL } from '../src/data/campaign';
import { Family, GUARD_RANGE, type Threat } from '../src/systems/family';
import { Companion } from '../src/systems/companion';
import { Rng } from '../src/core/rng';

const DT = 1 / 60;

function setup(level: FootLevel, seed = 1): { w: FootWorld; world: { blocked: (x: number, y: number, r: number) => boolean; width: number; depth: number }; fam: Family } {
  const w = new FootWorld(seed, level);
  for (const z of w.zombies) z.active = false;
  const world = { blocked: (x: number, y: number, r: number) => w.blocked(x, y, r), width: level.width, depth: level.depth };
  const fam = new Family();
  fam.reset(world, w);
  return { w, world, fam };
}

const zombie = (x: number, y: number, lunge = 0): Threat => ({ x, y, active: true, down: 0, lunge });

describe('Tanvi and Lara on foot', () => {
  it('start beside Raj on free floor, never inside him or each other', () => {
    for (const level of [STAIRWELL, APARTMENT]) {
      const { w, fam } = setup(level);
      for (const m of [fam.tanvi, fam.lara]) {
        expect(Math.hypot(m.x - w.x, m.y - w.y)).toBeGreaterThan(0.5);
        expect(w.blocked(m.x, m.y, 0.22)).toBe(false);
      }
      expect(Math.hypot(fam.tanvi.x - fam.lara.x, fam.tanvi.y - fam.lara.y)).toBeGreaterThan(0.3);
    }
  });

  it('keep up with Raj round the apartment without walking into walls, Lara by her mother', () => {
    const { w, world, fam } = setup(APARTMENT, 3);
    const rng = new Rng(5);
    let target: [number, number] = [w.x, w.y];
    let far = 0;
    for (let i = 0; i < 60 * 60; i++) {
      if (Math.hypot(target[0] - w.x, target[1] - w.y) < 0.5 || i % 400 === 0) {
        for (let k = 0; k < 40; k++) {
          target = [rng.range(1, APARTMENT.width - 1), rng.range(1, APARTMENT.depth - 1)];
          if (!w.blocked(target[0], target[1], 0.4)) break;
        }
      }
      const pause = Math.floor(i / 60) % 7 === 6;
      w.update(DT, pause ? 0 : target[0] - w.x, pause ? 0 : target[1] - w.y, false, false);
      fam.update(DT, world, w, [], w.crates);
      for (const m of [fam.tanvi, fam.lara]) expect(w.blocked(m.x, m.y, 0.2)).toBe(false);
      if (Math.hypot(fam.lara.x - fam.tanvi.x, fam.lara.y - fam.tanvi.y) > 3) far += DT;
    }
    // Lara strays from her mother only briefly (a doorway, a turn).
    expect(far).toBeLessThan(3);
  });

  it('Lara hides behind Tanvi and Tanvi stands guard when a zombie comes near', () => {
    const { w, world, fam } = setup(APARTMENT);
    const t = fam.tanvi;
    const z = zombie(t.x + GUARD_RANGE * 0.6, t.y);
    for (let i = 0; i < 90; i++) fam.update(DT, world, w, [z], []);
    expect(t.mood).toBe('guard');
    expect(fam.lara.mood).toBe('hide');
    // Tanvi looks at it; Lara is further from it than her mother.
    expect(Math.cos(t.look - Math.atan2(z.y - t.y, z.x - t.x))).toBeGreaterThan(0.9);
    expect(Math.hypot(fam.lara.x - z.x, fam.lara.y - z.y)).toBeGreaterThan(Math.hypot(t.x - z.x, t.y - z.y));
    expect(fam.holding).toBe(false);
  });

  it('Tanvi shoves a zombie lunging at Raj beside her, then needs a while before the next', () => {
    const { w, world, fam } = setup(APARTMENT);
    const t = fam.tanvi;
    // Not straight away: they have only just arrived.
    for (let i = 0; i < 60 * 5; i++) fam.update(DT, world, w, [], []);
    const z = zombie((t.x + w.x) / 2 + 0.3, (t.y + w.y) / 2, 0.3);
    fam.update(DT, world, w, [z], []);
    expect(fam.calls).toEqual([expect.objectContaining({ who: 'tanvi', kind: 'shove', index: 0 })]);
    expect(t.mood).toBe('shove');
    fam.update(DT, world, w, [z], []);
    expect(fam.calls.some((c) => c.kind === 'shove')).toBe(false);
  });

  it('Lara warns Raj of a zombie behind him, and Tanvi points out supplies once each', () => {
    const { w, world, fam } = setup(APARTMENT);
    w.facing = 0;
    const back = zombie(w.x - 4, w.y);
    let warned = 0;
    for (let i = 0; i < 60 * 8; i++) {
      fam.update(DT, world, w, [back], []);
      warned += fam.calls.filter((c) => c.who === 'lara' && c.kind === 'behind').length;
    }
    expect(warned).toBeGreaterThanOrEqual(1);
    expect(warned).toBeLessThanOrEqual(1);
    const crates = [{ x: fam.tanvi.x + 3, y: fam.tanvi.y, active: true }];
    let pointed = 0;
    for (let i = 0; i < 60 * 20; i++) {
      fam.update(DT, world, w, [], crates);
      pointed += fam.calls.filter((c) => c.kind === 'loot').length;
    }
    expect(pointed).toBe(1);
  });
});

describe('FootWorld.interfere', () => {
  it('breaks a lunge and pushes the zombie back without hurting it', () => {
    const w = new FootWorld(1, APARTMENT);
    const z = w.zombies.find((k) => k.active) ?? w.zombies[0]!;
    z.active = true;
    z.down = 0;
    z.lunge = 0.4;
    const hp = z.hp;
    w.interfere(w.zombies.indexOf(z), z.x - 1, z.y, 1, 1.6);
    expect(z.lunge).toBe(0);
    expect(z.stagger).toBeGreaterThanOrEqual(1);
    expect(z.kx).toBeGreaterThan(0);
    expect(z.hp).toBe(hp);
  });
});

describe('Companion options', () => {
  it('a person keeps a shorter gap than the dog and restart heads straight for the leader', () => {
    const c = new Companion({ gapMin: 0.5, gapMax: 1 });
    expect(c.opt.gapMin).toBe(0.5);
    expect(c.opt.rad).toBe(0.25);
    const world = { blocked: () => false, width: 20, depth: 20 };
    const lead = { x: 10, y: 10, alive: true };
    c.reset(world, lead, 0);
    c.restart({ x: 15, y: 10, alive: true });
    for (let i = 0; i < 120; i++) c.update(DT, world, { x: 15, y: 10, alive: true });
    expect(Math.hypot(c.x - 15, c.y - 10)).toBeLessThan(1.1);
  });
});
