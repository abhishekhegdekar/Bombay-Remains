import { describe, expect, it } from 'vitest';
import { CAMP_ORDER, campaignNodes, chapterAt, stopLevel } from '../src/data/campaign';
import { questsFor } from '../src/data/quests';
import { FootWorld, ZOMBIES, type FootLevel, type Zombie } from '../src/systems/foot';
import { DRUM, EYES, PACK, STONE, type Way } from '../src/systems/hunt';
import { BRISK, FootBot, STEADY } from '../tools/footBot';

const STEP = 1 / 60;

/** A bare yard, with nobody in it but who is put there. */
function yard(who: Array<Partial<Zombie>>): FootWorld {
  const w = new FootWorld(1, { layout: 'mall', width: 24, depth: 34, goal: 9, supplies: ['fuel'], zombies: { walker: Math.max(1, who.length) }, crates: 1 });
  w.shelves.length = 0;
  w.things.length = 0;
  w.zombies.forEach((z, i) => {
    const q = who[i];
    z.active = !!q;
    if (!q) return;
    const type = q.type ?? 'walker';
    Object.assign(z, { type, hp: ZOMBIES[type].hp, hp0: q.hp ?? ZOMBIES[type].hp, wanderT: 99, idle: true, lunge: 0, stagger: 0, down: 0 }, q);
    z.wanderA = z.facing;
  });
  w.x = 12;
  w.y = 12;
  w.facing = Math.PI / 2;
  return w;
}

/** Steps the world, and stops as soon as `until` holds. Seconds gone by. */
function run(w: FootWorld, sec: number, stick: (t: number) => [number, number, boolean?, boolean?], until: () => boolean = () => false): number {
  let t = 0;
  while (t < sec && !until()) {
    const [x, y, hit, dodge] = stick(t);
    w.clearEvents();
    w.update(STEP, x, y, hit ?? false, dodge ?? false);
    t += STEP;
  }
  return t;
}

const still = (): [number, number] => [0, 0];
const UP = Math.PI / 2;
const DOWN = -Math.PI / 2;

describe('sneaking', () => {
  it('one that looks his way sees him in a moment; behind it he can stand as he likes, and low he has longer everywhere', () => {
    const seen = (facing: number, low: boolean): number => {
      const w = yard([{ x: 12, y: 18, facing }]);
      w.pack.low = low;
      return run(w, 12, still, () => w.zombies[0]!.seen);
    };
    expect(seen(DOWN, false)).toBeLessThan(1.6);
    expect(seen(DOWN, true)).toBeGreaterThan(seen(DOWN, false) * 1.4);
    // Six metres behind it he can stand as long as he likes.
    expect(seen(UP, false)).toBeGreaterThan(11.9);
  });

  it('he can come up behind one and put it down with one quiet blow; walking up to it, it turns round', () => {
    const w = yard([{ x: 12, y: 17, facing: UP }, { x: 17, y: 17, facing: UP }]);
    const [a, b] = w.zombies as [Zombie, Zombie];
    w.pack.low = true;
    run(w, 8, () => [0, 1], () => a.y - w.y < 1.5);
    expect(a.seen).toBe(false);
    run(w, 0.1, () => [0, 0, true], () => a.down > 0);
    expect(a.down).toBeGreaterThan(0);
    expect(w.pack.events.silent).toBe(true);
    run(w, 2, still);
    expect(b.seen || b.hunt > 0).toBe(false);

    const loud = yard([{ x: 12, y: 17, facing: UP }]);
    run(loud, 8, () => [0, 1], () => loud.zombies[0]!.y - loud.y < 1.2);
    expect(loud.zombies[0]!.seen).toBe(true);
  });

  it('a counter hides him while he is down behind it, not when he stands up', () => {
    for (const low of [true, false]) {
      const w = yard([{ x: 12, y: 18, facing: DOWN }]);
      w.shelves.push({ x: 12, y: 13, hw: 2, hh: 0.4, kind: 1 });
      w.pack.low = low;
      run(w, 4, still);
      expect(w.zombies[0]!.seen, low ? 'down' : 'up').toBe(!low);
    }
  });

  it('it makes up its mind first: the eye fills before it comes for him', () => {
    const w = yard([{ x: 12, y: 19.5, facing: DOWN }]);
    const z = w.zombies[0]!;
    run(w, 3, still, () => (z.aware ?? 0) > EYES.doubt);
    expect(z.seen).toBe(false);
    expect(w.pack.eye).toBeGreaterThan(0.3);
    expect(w.pack.eye).toBeLessThan(1);
    run(w, 3, still, () => z.seen);
    expect(w.pack.eye).toBe(1);
  });

  it('a stone turns their heads and sends them to look; it stops at a wall, and there are only so many', () => {
    const w = yard([{ x: 14, y: 17, facing: UP }]);
    const z = w.zombies[0]!;
    w.pack.low = true;
    w.facing = 0;
    run(w, 0.05, () => [0, 0, false, true]);
    expect(w.pack.stones).toBe(STONE.start - 1);
    run(w, 1, still, () => w.pack.events.stone);
    expect(w.pack.events.x).toBeCloseTo(w.x + STONE.range, 0);
    expect(Math.hypot(z.lastX - w.pack.events.x, z.lastY - w.y)).toBeLessThan(0.1);
    const x0 = z.x;
    run(w, 2.5, still);
    expect(z.x).toBeGreaterThan(x0 + 0.8);
    w.shelves.push({ x: 14, y: 12, hw: 0.2, hh: 3, kind: 0 });
    w.facing = 0;
    w.pack.toss();
    expect(w.pack.air.x1).toBeLessThan(14);
    w.pack.stones = 0;
    w.pack.air.k = -1;
    expect(w.pack.toss()).toBe(false);
  });
});

describe('packs', () => {
  it('the one that finds him calls the others round it, and not those far off', () => {
    const w = yard([{ x: 12, y: 18, facing: DOWN }, { x: 16, y: 21, facing: UP }, { x: 8, y: 21, facing: UP }, { x: 22, y: 32, facing: UP }]);
    let calls = 0;
    run(w, 3, () => { calls += w.pack.events.rally ? 1 : 0; return [0, 0]; });
    expect(calls).toBe(1);
    expect(w.zombies.slice(0, 4).map((z) => z.seen)).toEqual([true, true, true, false]);
  });

  it('only a few strike at a time; the rest close the ring and wait for an opening', () => {
    const w = yard(Array.from({ length: 8 }, (_, i) => ({ x: 12 + Math.cos(i) * 4, y: 12 + Math.sin(i) * 4, facing: i + Math.PI, seen: true, hunt: 4, variant: i })));
    let most = 0;
    let ring = 0;
    let n = 0;
    run(w, 9, (t) => {
      w.hp = 100;
      most = Math.max(most, w.zombies.filter((z) => z.active && z.lunge > 0).length);
      if (t > 5) {
        n++;
        ring += w.zombies.filter((z) => z.active && Math.hypot(z.x - w.x, z.y - w.y) < PACK.ring + 1).length;
      }
      return [0, 0];
    });
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(PACK.most + 1);
    // They are all there, though.
    expect(ring / n).toBeGreaterThan(6);
  });

  it('they look for him where they lost him, and give up after a while', () => {
    const w = yard([{ x: 12, y: 17, facing: DOWN, seen: true, hunt: 4, lastX: 12, lastY: 12 }]);
    const z = w.zombies[0]!;
    w.shelves.push({ x: 12, y: 6, hw: 11.5, hh: 0.3, kind: 0 });
    w.x = 12;
    w.y = 3;
    run(w, 12, still, () => (z.search ?? 0) > 0);
    expect(z.search).toBeGreaterThan(0);
    const x0 = z.x;
    const y0 = z.y;
    let far = 0;
    run(w, PACK.search + 4, () => { far = Math.max(far, Math.hypot(z.x - x0, z.y - y0)); return [0, 0]; }, () => !z.seen);
    expect(far).toBeGreaterThan(1);
    expect(z.seen).toBe(false);
  });
});

/** One with a name and a way of its own, six metres off, and after him. */
const boss = (way: Way, more: Partial<Zombie> = {}): FootWorld => yard([{ type: 'brute', name: 'X', hp: 20, way, x: 12, y: 18, facing: DOWN, seen: true, aware: 1, hunt: 4, lastX: 12, lastY: 12, ...more }]);

describe('bosses that need a plan', () => {
  it('the bull runs him down if he stands there, and runs into the wall if he steps aside', () => {
    const w = boss('bull');
    const hp = w.hp;
    run(w, 6, still, () => w.hp < hp);
    expect(hp - w.hp).toBeGreaterThan(10);

    const v = boss('bull', { y: 17 });
    const z = v.zombies[0]!;
    v.shelves.push({ x: 12, y: 8, hw: 6, hh: 0.4, kind: 0 });
    // Blows slide off its hide until then.
    v.pack.takes(z, 1, v.x, v.y);
    expect(v.pack.blow).toBe('slid');
    run(v, 6, () => (z.act === 'run' ? [1, 0] : [0, 0]), () => z.act === 'dazed');
    expect(z.act).toBe('dazed');
    expect(v.hp).toBe(100);
    expect(v.pack.takes(z, 1, v.x, v.y)).toBeGreaterThan(1.5);
    // It is over before he can finish it: it takes more than one run.
    run(v, 6, still, () => z.act !== 'dazed');
    expect(z.act).not.toBe('dazed');
  });

  it('the guard takes blows from the front for nothing, and turns slowly: go round it, or wait until it has struck', () => {
    const w = boss('guard', { y: 14 });
    const z = w.zombies[0]!;
    z.nose = DOWN;
    expect(w.pack.takes(z, 1, 12, 12)).toBeLessThan(0.3);
    expect(w.pack.takes(z, 1, 12, 16)).toBeGreaterThan(1);
    run(w, 6, still, () => z.act === 'open');
    expect(z.act).toBe('open');
    expect(w.pack.takes(z, 1, w.x, w.y)).toBeGreaterThan(1);
  });

  it('the blind one goes for his steps and for a stone, and passes him by while he keeps still', () => {
    const quiet = boss('ears', { seen: false, hunt: 0 });
    run(quiet, 5, still);
    expect(quiet.zombies[0]!.act).not.toBe('rush');

    const w = boss('ears', { seen: false, hunt: 0 });
    const z = w.zombies[0]!;
    run(w, 1, () => [1, 0], () => z.act === 'rush');
    expect(z.act).toBe('rush');

    const s = boss('ears', { seen: false, hunt: 0 });
    s.pack.low = true;
    s.facing = 0;
    s.pack.toss();
    run(s, 1.2, still, () => s.zombies[0]!.act === 'rush');
    expect(s.zombies[0]!.lastX).toBeGreaterThan(16);
    run(s, 5, still, () => s.zombies[0]!.act === 'flail');
    expect(s.zombies[0]!.x).toBeGreaterThan(14.5);
    expect(s.hp).toBe(100);
  });

  it('the crier works the others up from a distance, runs from him, and has soon run out of breath', () => {
    const w = yard([
      { type: 'runner', way: 'crier', hp: 6, x: 12, y: 19, facing: DOWN, seen: true, aware: 1, hunt: 4, lastX: 12, lastY: 12 },
      { x: 4, y: 22, facing: UP }, { x: 20, y: 22, facing: UP },
    ]);
    const z = w.zombies[0]!;
    run(w, 6, still, () => w.pack.fury > 0);
    expect(w.pack.fury).toBeGreaterThan(0);
    expect(w.pack.heat).toBeGreaterThan(1);
    run(w, 12, () => {
      w.hp = 100;
      const a = Math.atan2(z.y - w.y, z.x - w.x);
      return [Math.cos(a), Math.sin(a)];
    }, () => z.act === 'dazed');
    expect(z.act).toBe('dazed');
    // Without it the others lose heart for a moment.
    w.strike(z, 99, w.x, w.y);
    expect(w.pack.fury).toBe(0);
    expect(w.zombies[1]!.stagger).toBeGreaterThan(1);
  });

  it('petrol catches from a blow, and takes everyone round it a moment later', () => {
    const w = yard([{ x: 13, y: 14, facing: UP, asleep: true }, { x: 11, y: 14.5, facing: UP, asleep: true }, { x: 20, y: 30, facing: UP, asleep: true }]);
    w.things.push({ x: 12, y: 13, hw: 0.3, hh: 0.3, kind: 'petrol', turn: 0 });
    w.pack.drums.push({ x: 12, y: 13, fuse: Infinity });
    expect(w.pack.light(12, 12.4, 0.8)).toBe(true);
    const t = run(w, 3, () => [0, -1], () => w.pack.events.burst);
    expect(t).toBeGreaterThan(DRUM.fuse - 0.1);
    expect(w.zombies.slice(0, 3).map((z) => z.down > 0 || z.hp <= 0)).toEqual([true, true, false]);
    expect(w.things.some((q) => q.kind === 'petrol')).toBe(false);
    expect(w.hp).toBe(100);
  });
});

describe('in the story', () => {
  const all = new Map<string, [string, FootLevel, number]>();
  for (const camp of CAMP_ORDER) campaignNodes(camp).forEach((n, i) => {
    if (n.kind === 'foot') all.set(JSON.stringify([n.level.tasks?.[0]?.goal]), [n.place, stopLevel(n, chapterAt(camp, i)[0], 0), chapterAt(camp, i)[0]]);
  });
  for (const q of questsFor('Camp')) if (q.level) all.set(q.title, [q.title, q.level, 7]);
  const bosses = [...all.values()].flatMap(([place, lv, ch]) => (lv.tasks ?? []).flatMap((s, i) => (s.rise ?? []).filter((r) => r.name).map((r) => ({ place, lv, ch, i, kind: s.kind, ...r }))));

  it('everyone with a name after the first has a way of fighting, and all four are met', () => {
    expect(bosses.length).toBeGreaterThan(15);
    for (const b of bosses) if (b.name !== 'Desai aunty') expect(b.way, `${b.name}, ${b.place}`).toBeTruthy();
    expect(new Set(bosses.map((b) => b.way).filter(Boolean)).size).toBe(4);
  });

  it('there is petrol about where there would be, out of the way of everything else', () => {
    let places = 0;
    for (const [place, lv] of all.values()) {
      if (!lv.drums) continue;
      places++;
      for (let seed = 1; seed <= 6; seed++) expect(new FootWorld(seed, lv).pack.drums.length, `${place}, floor ${seed}`).toBeGreaterThanOrEqual(lv.drums.length - 1);
    }
    expect(places).toBeGreaterThan(10);
  });

  it('each can be beaten by its own weakness in under a minute and a half, by somebody who takes their time and by somebody in a hurry', () => {
    const bad: string[] = [];
    for (const b of bosses) for (const [style, seed] of [[STEADY, 5], [BRISK, 6]] as const) {
      // (Where there is a job to do meanwhile, he need not be beaten at all.)
      if (b.kind !== 'clear') continue;
      const w = new FootWorld(seed, b.lv);
      w.weapon = b.ch >= 4 ? 'machete' : 'bat';
      w.reset(seed, b.lv, b.i);
      const bot = new FootBot(w, style, seed);
      const z = w.tasks.boss!;
      let t = 0;
      while (t < 90 && w.alive && z.down === 0) {
        bot.update();
        w.clearEvents();
        t += STEP;
      }
      if (z.down === 0) bad.push(`${b.name} (${b.way}), ${b.place}: ${w.alive ? 'still up' : 'Raj is down'} after ${t.toFixed(0)} s, ${z.hp.toFixed(1)} left`);
    }
    expect(bad).toEqual([]);
  }, 60_000);
});
