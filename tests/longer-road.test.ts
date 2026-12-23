import { describe, expect, it } from 'vitest';
import { CAMP_ORDER, campaignNodes, migrateNode, type CampaignNode, type ChoiceOption, type FootNode, type SceneNode } from '../src/data/campaign';
import { FootWorld } from '../src/systems/foot';
import { parseSave, SAVE_VERSION } from '../src/storage/save';
import { flagsAllow, visibleLines } from '../src/systems/staging';

const scenes = (list: CampaignNode[]): SceneNode[] => list.filter((n): n is SceneNode => n.kind === 'scene');
const kale = (id: (typeof CAMP_ORDER)[number]): SceneNode[] => scenes(campaignNodes(id)).filter((n) => n.scene.lines.some((l) => l.name === 'Vikram Kale'));
const shown = (opts: ChoiceOption[], flags: string[]): string[] => opts.filter((o) => flagsAllow(o, flags)).map((o) => o.label);

describe('The longer road', () => {
  it('every road has three stops to explore, each with a task, a way in and a way out', () => {
    for (const id of CAMP_ORDER) {
      const list = campaignNodes(id);
      const stops = list.filter((n): n is FootNode => n.kind === 'foot' && !!n.level.helps);
      expect(stops.length, id).toBe(3);
      for (const s of stops) {
        const i = list.indexOf(s);
        expect(list[i - 1]!.kind).toBe('scene');
        expect(list[i + 1]!.kind).toBe('scene');
        expect(['temple', 'falls', 'shore']).toContain(s.level.layout);
        // Every supply has a name for what it really is, and there are enough to reach the goal.
        expect(s.level.supplies.length).toBeGreaterThanOrEqual(s.level.goal);
        for (const k of s.level.supplies) expect(s.level.supplyNames?.[k], `${s.place} ${k}`).toBeTruthy();
      }
      // A ghat temple on every road, and water somewhere on it.
      expect(stops.some((s) => s.level.layout === 'temple')).toBe(true);
      expect(stops.some((s) => s.level.layout !== 'temple')).toBe(true);
    }
  });

  it('every new on-foot level can be finished: the supplies are on the ground and the way out opens', () => {
    for (const id of CAMP_ORDER) {
      for (const n of campaignNodes(id)) {
        if (n.kind !== 'foot' || !n.since) continue;
        const w = new FootWorld(7, n.level);
        const supplies = w.crates.filter((c) => c.active && n.level.supplies.includes(c.kind));
        expect(supplies.length, n.place).toBeGreaterThanOrEqual(n.level.goal);
        // Nothing spawns inside a wall: every crate and Raj stand clear of the blockers.
        for (const c of w.crates) expect(w.walled(c.x, c.y, 0.2), `${n.place} crate at ${c.x},${c.y}`).toBe(false);
        expect(w.blocked(w.x, w.y, 0.3), `${n.place} start`).toBe(false);
      }
    }
  });

  it('a clue is found at the supermarket and one more stop on every road', () => {
    for (const id of CAMP_ORDER) {
      const clues = campaignNodes(id).filter((n): n is FootNode => n.kind === 'foot' && !!n.level.clue);
      expect(clues.length, id).toBe(2);
      expect(clues.filter((c) => c.level.clue!.flag === 'clue:manifest')).toHaveLength(1);
      for (const c of clues) expect(c.level.clue!.flag.length).toBeLessThan(24);
    }
  });

  it('Kale meets Raj twice; paying at the pump skips it, a tow skips the roadblock after', () => {
    for (const id of CAMP_ORDER) {
      const list = campaignNodes(id);
      const [pump, block] = kale(id);
      expect(pump && block, id).toBeTruthy();
      const after = (n: SceneNode): CampaignNode => list[list.indexOf(n) + 1]!;
      expect(after(pump!)).toMatchObject({ kind: 'foot', skipIf: ['gang:paid'] });
      expect((after(pump!) as FootNode).level.layout).toBe('pump');
      expect((after(block!) as FootNode).level.layout).toBe('roadblock');
      expect(after(block!).skipIf).toEqual(['gang:camp', 'gang:tow']);
    }
  });

  it('how the pump went decides what Kale says and offers at the roadblock', () => {
    const block = kale('north')[1]!;
    const opts = block.scene.choice!.options;
    // Fought him: no talk of the ship, and only paying or doing it yourself.
    expect(shown(opts, ['gang:fought'])).toEqual(['Pay 40 scrap to pass', 'Clear the wrecks yourself']);
    expect(visibleLines(block.scene.lines, ['gang:fought']).some((l) => l.text.includes('Nerina'))).toBe(false);
    // Paid him: he talks, and every answer hears about the ship.
    expect(shown(opts, ['gang:paid'])).toHaveLength(3);
    expect(visibleLines(block.scene.lines, ['gang:paid']).some((l) => l.text.includes('Nerina'))).toBe(true);
    for (const o of opts.filter((op) => flagsAllow(op, ['gang:paid']))) expect([o.flag, ...(o.flags ?? [])]).toContain('clue:kale');
  });

  it('conditions can name any of several flags', () => {
    expect(flagsAllow({ if: 'a|b' }, ['b'])).toBe(true);
    expect(flagsAllow({ if: 'a|b' }, ['c'])).toBe(false);
    expect(flagsAllow({ unless: 'a|b' }, ['a'])).toBe(false);
    expect(flagsAllow({ unless: 'a|b' }, [])).toBe(true);
  });

  it('every survivor answer leaves a flag the ending can read, short enough to be saved', () => {
    for (const id of CAMP_ORDER) {
      for (const n of scenes(campaignNodes(id))) {
        for (const o of n.scene.choice?.options ?? []) for (const f of [o.flag, ...(o.flags ?? [])]) if (f) expect(f.length, f).toBeLessThan(24);
        if (n.scene.choice?.prompt.startsWith('What do you do about')) {
          expect(n.scene.choice.options.map((o) => o.flag?.split(':')[0])).toEqual(['took', 'gave', 'left']);
        }
      }
    }
  });

  it('an older save carries on from the same place in the longer story', () => {
    for (const id of CAMP_ORDER) {
      const list = campaignNodes(id);
      const old = list.filter((n) => !n.since);
      for (let i = 0; i < old.length; i++) expect(list[migrateNode(id, i)]).toBe(old[i]);
      const s = parseSave(JSON.stringify({ v: 7, campaign: { started: true, camp: id, node: 20, flags: ['note'] }, slots: [{ campaign: { camp: id, node: 9 } }] }));
      expect(s.v).toBe(SAVE_VERSION);
      expect(s.campaign.node).toBe(migrateNode(id, 20));
      expect(list[s.campaign.node]).toBe(old[20]);
    }
    // The same from the version before this one, which had all but the high places.
    for (const id of CAMP_ORDER) {
      const list = campaignNodes(id);
      const was = list.filter((n) => (n.since ?? 0) < 10);
      expect(list.length - was.length, id).toBeGreaterThanOrEqual(2);
      for (const i of [0, 12, 20, 26, 30, was.length - 1]) {
        const s = parseSave(JSON.stringify({ v: 9, campaign: { started: true, camp: id, node: i }, slots: [{ campaign: { started: true, camp: id, node: i } }] }));
        expect(list[s.campaign.node], `${id} ${i}`).toBe(was[i]);
        expect(s.slots[0]!.campaign.node).toBe(s.campaign.node);
      }
    }
    // No road chosen yet: the prologue did not change.
    expect(parseSave(JSON.stringify({ v: 7, campaign: { started: true, camp: null, node: 4 } })).campaign.node).toBe(4);
  });

  it('a whole run keeps every flag it could set', () => {
    const s = parseSave(JSON.stringify({ v: SAVE_VERSION, campaign: { flags: Array.from({ length: 40 }, (_, i) => `f:${i}`) } }));
    expect(s.campaign.flags).toHaveLength(40);
  });

  it('only someone met on the road walks in, and every survivor the road meets first arrives on foot', () => {
    for (const id of CAMP_ORDER) {
      for (const n of scenes(campaignNodes(id))) {
        for (const l of n.scene.lines) if (l.enter) expect(l.who, n.place).toBe('survivor');
        if (n.scene.choice?.prompt.startsWith('What do you do about')) expect(n.scene.lines[0]!.enter).toBe(true);
      }
    }
  });
});
