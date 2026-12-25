import { describe, expect, it } from 'vitest';
import { DogJobs } from '../src/systems/dogJobs';
import { FootWorld, ZOMBIES, type Zombie } from '../src/systems/foot';
import { Sheru } from '../src/systems/sheru';
import { dangers, LIGHT, prey, SENSE, WolfLight, type Danger } from '../src/systems/wolfLight';

const DT = 1 / 60;

function scene(who: Array<Partial<Zombie>>): { w: FootWorld; dog: Sheru; jobs: DogJobs } {
  const w = new FootWorld(1, { layout: 'mall', width: 24, depth: 34, goal: 9, supplies: ['fuel'], zombies: { walker: Math.max(1, who.length) }, crates: 1 });
  w.shelves.length = 0;
  w.things.length = 0;
  for (const c of w.crates) c.active = false;
  w.zombies.forEach((z, i) => {
    z.active = i < who.length;
    if (z.active) Object.assign(z, { type: 'walker', hp: ZOMBIES.walker.hp, hp0: ZOMBIES.walker.hp, wanderT: 99, idle: true, lunge: 0, stagger: 0, down: 0 }, who[i]);
  });
  w.x = 12;
  w.y = 12;
  const dog = new Sheru();
  dog.reset(w, w, 1);
  const jobs = new DogJobs(dog);
  jobs.wolf.woken = true;
  return { w, dog, jobs };
}

describe('the light in him', () => {
  it('fills with the blows Raj lands, in a fight or two, and not with nothing', () => {
    const l = new WolfLight();
    l.feed(0, 0, false);
    expect(l.charge).toBe(0);
    let dead = 0;
    // Three blows for each of them.
    for (; l.charge < 1 && dead < 50; dead++) l.feed(3, 1, false);
    expect(dead).toBeGreaterThan(3);
    expect(dead).toBeLessThan(9);
  });

  it('is not to be had before the first time, burns for its seconds and is then empty', () => {
    const l = new WolfLight();
    l.charge = 1;
    expect(l.light()).toBe(false);
    l.woken = true;
    expect(l.light()).toBe(true);
    l.feed(10, 10, true);
    let t = 0;
    for (; l.lit; t += DT) l.step(DT);
    expect(t).toBeCloseTo(LIGHT.lasts, 1);
    expect(l.charge).toBe(0);
  });

  it('puts down a crowd round Raj, and Sheru is an ordinary dog again after it', () => {
    const { w, jobs } = scene([{ x: 15, y: 15 }, { x: 9, y: 15 }, { x: 12, y: 18 }, { x: 16, y: 11 }]);
    jobs.wolf.charge = 1;
    expect(jobs.shine(w)).toBe(true);
    let t = 0;
    for (; t < 14 && (jobs.wolf.lit || jobs.busy); t += DT) {
      w.clearEvents();
      w.update(DT, 0, 0, false, false);
      jobs.update(DT, w, w);
    }
    expect(w.zombies.some(prey)).toBe(false);
    expect(jobs.wolf.lit).toBe(false);
    expect(jobs.air).toBe(0);
    expect(w.alive).toBe(true);
  });
});

describe('what Sheru tells Raj', () => {
  it('calls him over to something worth having, once, and not for scrap or in a fight', () => {
    const call = (kind: 'med' | 'scrap', who: Array<Partial<Zombie>> = []): boolean => {
      const { w, jobs } = scene(who);
      Object.assign(w.crates[0]!, { active: true, kind, x: 15, y: 15 });
      for (let t = 0; t < 6; t += DT) {
        jobs.update(DT, w, w);
        if (jobs.called) return true;
      }
      return false;
    };
    expect(call('med')).toBe(true);
    expect(call('scrap')).toBe(false);
    expect(call('med', [{ x: 13, y: 16 }])).toBe(false);
  });

  it('marks who is coming, nearest first and whoever is about to strike before that, and never too many', () => {
    const at = (x: number, y: number, o: Partial<Zombie> = {}): Zombie => ({ active: true, type: 'walker', x, y, hp: 3, facing: 0, lunge: 0, stagger: 0, down: 0, hunt: 4, ...o }) as Zombie;
    const out: Danger[] = [];
    dangers({ x: 0, y: 0 }, [at(6, 0), at(3, 0), at(5, 0, { lunge: 0.4 })], out);
    expect(out.map((d) => d.x)).toEqual([5, 3, 6]);
    expect(out[1]!.near).toBeGreaterThan(out[2]!.near);
    // Asleep, down, far off, or not aware of him and some way away: nothing to say.
    dangers({ x: 0, y: 0 }, [at(3, 0, { asleep: true }), at(3, 0, { down: 1 }), at(SENSE.range + 1, 0), at(8, 0, { hunt: 0 })], out);
    expect(out).toEqual([]);
    dangers({ x: 0, y: 0 }, Array.from({ length: 20 }, (_, i) => at(2 + i * 0.1, 0)), out);
    expect(out.length).toBe(SENSE.most);
  });
});
