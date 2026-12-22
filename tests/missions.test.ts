import { describe, expect, it } from 'vitest';
import { CAMP_ORDER, campaignNodes, chapterAt, gatesLevel, scaleLevel } from '../src/data/campaign';
import { questsFor } from '../src/data/quests';
import { FootWorld, type FootLevel } from '../src/systems/foot';
import { FootTasks } from '../src/systems/footTasks';
import { BRISK, playFoot, STEADY } from '../tools/footBot';

/** Every place on foot, as the story sends Raj there. */
function levels(): Array<[string, FootLevel, number]> {
  const out = new Map<string, [string, FootLevel, number]>();
  for (const camp of CAMP_ORDER) {
    campaignNodes(camp).forEach((n, i) => {
      if (n.kind !== 'foot') return;
      const ch = chapterAt(camp, i)[0];
      const lv = n.level.layout === 'gates' ? gatesLevel(0) : scaleLevel(n.level, ch);
      const key = JSON.stringify([n.level.tasks?.[0]?.goal, n.level.layout]);
      if (!out.has(key)) out.set(key, [`${n.place} (${n.level.layout})`, lv, ch]);
    });
  }
  return [...out.values(), ...questsFor('Camp').map((q): [string, FootLevel, number] => [`camp job: ${q.title}`, q.level, 7])];
}

const world = (seed: number, level: FootLevel, chapter: number): FootWorld => {
  const w = new FootWorld(seed, level);
  w.weapon = chapter >= 4 ? 'machete' : 'bat';
  w.reset(seed, level);
  return w;
};

describe('missions on foot', () => {
  const all = levels();

  it('every place has one of its own, of several different steps', () => {
    expect(all.length).toBeGreaterThan(22);
    const goals = new Map<string, string>();
    for (const [name, lv] of all) {
      const steps = lv.tasks ?? [];
      expect(steps.length, name).toBeGreaterThanOrEqual(4);
      expect(new Set(steps.map((s) => s.kind)).size, name).toBeGreaterThanOrEqual(3);
      expect(lv.out, name).toBeTruthy();
      for (const s of steps) {
        expect(goals.get(s.goal), `${name}: "${s.goal}" is also said at ${goals.get(s.goal)}`).toBeUndefined();
        goals.set(s.goal, name);
        // Something is said at every step, and short enough to read while walking.
        expect(s.say?.length ?? 0, `${name}: ${s.goal}`).toBeGreaterThan(0);
        for (const l of [...(s.say ?? []), ...(s.parts ?? [])]) expect(l.text.length, l.text).toBeLessThan(125);
        expect(s.goal.length, s.goal).toBeLessThan(112);
        expect(s.label.length, s.label).toBeLessThan(22);
        const places = s.kind === 'work' || s.kind === 'reach' ? s.at.length : s.kind === 'carry' ? s.from.length : 0;
        if (s.parts) expect(s.parts.length, `${name}: ${s.goal}`).toBe(places);
      }
    }
  });

  it('there is a slot for everyone who gets up or comes in', () => {
    for (const [name, lv] of all) for (const s of lv.tasks ?? []) {
      const n = (s.rise ?? []).reduce((q, r) => q + (r.n ?? 1), 0);
      expect(FootTasks.pool(lv.tasks!), name).toBeGreaterThanOrEqual(n);
    }
  });

  it('every one can be played to the end, slowly or in a hurry', () => {
    const bad: string[] = [];
    for (const [name, lv, ch] of all) {
      // (tools/playtime.mjs plays them many more times over.)
      for (const [style, seed] of [[STEADY, 1], [BRISK, 2]] as const) {
        const r = playFoot(world(seed, lv, ch), style, seed, 600);
        if (!r.done) bad.push(`${name}, seed ${seed}: ${r.at}`);
        if (r.downs > 2) bad.push(`${name}, seed ${seed}: down ${r.downs} times`);
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('goes in again at any step after going down, and can still be finished', () => {
    const bad: string[] = [];
    for (const [name, lv, ch] of all) for (let from = 1; from < lv.tasks!.length; from++) {
      const w = world(20 + from, lv, ch);
      w.reset(20 + from, lv, from);
      if (w.blocked(w.x, w.y, 0.31)) bad.push(`${name}: step ${from} starts in something`);
      const r = playFoot(w, BRISK, 20 + from, 600);
      if (!r.done) bad.push(`${name} from step ${from}: ${r.at}`);
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('keeps what there is to do clear of crates and walls, on every floor', () => {
    const bad: string[] = [];
    for (const [name, lv] of all) for (let seed = 1; seed <= 25; seed++) {
      const w = new FootWorld(seed, lv);
      lv.tasks!.forEach((s, i) => {
        for (const p of [...w.tasks.at[i]!, ...(w.tasks.to[i] ? [w.tasks.to[i]!] : [])]) {
          if (w.walled(p[0], p[1], 0.33)) bad.push(`${name}, seed ${seed}: ${s.kind} ${i} in a wall at ${p.map((x) => x.toFixed(1)).join(', ')}`);
        }
        // Not moved so far that the words about it are wrong.
        const asked = s.kind === 'work' || s.kind === 'reach' ? s.at : s.kind === 'carry' ? s.from : s.kind === 'escort' ? [s.at] : [];
        asked.forEach((q, k) => {
          const p = w.tasks.at[i]![k]!;
          if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 4) bad.push(`${name}, seed ${seed}: ${s.kind} ${i} asked for at ${q.join(', ')} came out at ${p.map((x) => x.toFixed(1)).join(', ')}`);
        });
      });
    }
    expect(bad.slice(0, 20)).toEqual([]);
  }, 60_000);
});
