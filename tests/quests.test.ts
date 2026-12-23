import { describe, expect, it } from 'vitest';
import { ending } from '../src/data/campaign';
import { boardQuests, campTrust, nightReady, questOpen, questsFor, TRUST_HIGH } from '../src/data/quests';
import { FootWorld, SUPPLY_KINDS } from '../src/systems/foot';
import { parseSave, SAVE_VERSION } from '../src/storage/save';

describe('Camp side quests', () => {
  const all = questsFor('Camp Tapi');

  it('ten quests, two of them needed for the final night', () => {
    expect(all.length).toBe(10);
    expect(new Set(all.map((q) => q.id)).size).toBe(10);
    expect(all.filter((q) => q.required).map((q) => q.id).sort()).toEqual(['fence', 'lights']);
    expect(nightReady([])).toBe(false);
    expect(nightReady(['lights'])).toBe(false);
    expect(nightReady(['lights', 'fence'])).toBe(true);
  });

  it('the note quest shows only if Lara left her note', () => {
    expect(boardQuests('X', []).some((q) => q.id === 'note')).toBe(false);
    expect(boardQuests('X', ['note']).some((q) => q.id === 'note')).toBe(true);
  });

  it('quests open in order and close once done', () => {
    const fence = all.find((q) => q.id === 'fence')!;
    expect(questOpen(fence, [])).toBe(false);
    expect(questOpen(fence, ['lights'])).toBe(true);
    expect(questOpen(fence, ['lights', 'fence'])).toBe(false);
    // Every quest a required one waits on is itself on the board.
    for (const q of all) if (q.after) expect(all.some((x) => x.id === q.after)).toBe(true);
  });

  it('every quest level builds, and its job can be finished', () => {
    for (const q of all) {
      const level = q.level;
      // The relay tower is climbed, not walked: tests/climb.test.ts plays it through.
      if (!level) expect(q.id).toBe('tower');
      else {
        const w = new FootWorld(3, level);
        // Every supply named on pick-up is one the level actually holds.
        for (const k of Object.keys(level.supplyNames ?? {})) expect(level.supplies).toContain(k);
        for (const k of level.supplies) expect(SUPPLY_KINDS).toContain(k);
        expect(level.supplies.length).toBeGreaterThanOrEqual(level.goal);
        for (const c of w.crates) expect(w.walled(c.x, c.y, 0.2)).toBe(false);
        expect(w.blocked(w.x, w.y, 0.3)).toBe(false);
        // Every job is a small story: several things to do, not one.
        expect(level.tasks!.length).toBeGreaterThan(2);
      }
      expect(q.intro.length).toBeGreaterThan(1);
      expect(q.outro.length).toBeGreaterThan(1);
      // At most one named survivor per scene: the staged set has one survivor's mark.
      for (const lines of [q.intro, q.outro]) expect(new Set(lines.filter((l) => l.who === 'survivor').map((l) => l.name)).size).toBeLessThanOrEqual(1);
    }
  });

  it('the camp has room to walk, people about, and the way out stays open', () => {
    const q = all.find((x) => x.id === 'supper')!;
    const w = new FootWorld(5, q.level!);
    expect(w.shelves.filter((s) => s.kind === 22).length).toBe(q.level!.people);
    // The lane up the middle is clear from the gate to the back.
    for (let y = 1; y < q.level!.depth - 13; y += 0.5) expect(w.walled(q.level!.width / 2, y, 0.3)).toBe(false);
  });

  it('a fence fight opens the way out only once the fence stands', () => {
    const q = all.find((x) => x.id === 'fence')!;
    const w = new FootWorld(2, q.level!);
    expect(w.exitOpen).toBe(false);
    // The compass points at the nearest one still standing.
    const t = w.target();
    expect(t).not.toBeNull();
    expect(w.zombies.some((z) => z.active && z.x === t!.x && z.y === t!.y)).toBe(true);
    w.kills = 7;
    w.update(1 / 60, 0, 0, false);
    expect(w.exitOpen).toBe(false);
    expect(w.tasks.step?.kind).toBe('carry');
  });

  it('trust adds up, and the final night reflects the quests done', () => {
    const { trust, max } = campTrust(['lights', 'fence'], []);
    expect(trust).toBe(5);
    expect(max).toBeGreaterThanOrEqual(TRUST_HIGH);
    expect(campTrust([], ['note']).max).toBeGreaterThan(max);
    const plain = ending(2, 1, 'north', [], ['lights', 'fence'], 5).lines.map((l) => l.text).join(' ');
    const full = ending(2, 1, 'north', [], all.map((q) => q.id), 20).lines.map((l) => l.text).join(' ');
    expect(plain).not.toContain('past the mountains');
    expect(full).toContain('past the mountains');
    expect(full).toContain('Half the camp');
    expect(ending(0, 0, 'south', [], ['signal'], 0).lines.map((l) => l.text).join(' ')).toContain('past the mountains');
    // The gate half is separate, and plays before the camp.
    expect(ending(2, 0, 'coast').gate[0]!.text).toContain('floodlights');
  });

  it('quest progress survives a save round trip', () => {
    const s = parseSave(JSON.stringify({ v: SAVE_VERSION, campaign: { started: true, camp: 'north', node: 40, quests: ['lights', 'fence', 7, 'x'.repeat(40)] } }));
    expect(s.campaign.quests).toEqual(['lights', 'fence']);
  });
});
