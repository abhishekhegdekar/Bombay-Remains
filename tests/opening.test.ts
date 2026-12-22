import { describe, expect, it } from 'vitest';
import { APARTMENT, campaignNodes, FLAT, PROLOGUE_INSERTED, STAIRWELL } from '../src/data/campaign';
import { FootWorld } from '../src/systems/foot';
import { parseSave, PROLOGUE_SHIFT } from '../src/storage/save';
import { BRISK, FootBot, playFoot, STEADY } from '../tools/footBot';

/** Walks Raj straight at a point, swinging at anything in the way, for up to `sec` seconds. */
function walkTo(w: FootWorld, x: number, y: number, sec: number): void {
  for (let i = 0; i < sec * 60 && w.alive && !w.escaped; i++) {
    const dx = x - w.x;
    const dy = y - w.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.3) return;
    w.update(1 / 60, dx / d, dy / d, i % 20 === 0);
  }
}

describe('Story opening', () => {
  it('starts in the flat, then the announcement, the stairwell, the lobby and the garage', () => {
    const kinds = campaignNodes(null).map((n) => (n.kind === 'foot' ? n.level.layout : n.kind));
    expect(kinds).toEqual(['scene', 'flat', 'scene', 'stairwell', 'apartment', 'scene', 'choose']);
    expect(PROLOGUE_INSERTED).toBe(PROLOGUE_SHIFT);
  });

  it('the flat: three things first, and Desai aunty only comes in at the end', () => {
    const w = new FootWorld(7, FLAT);
    expect(w.zombies.filter((z) => z.active)).toHaveLength(0);
    expect(w.exitOpen).toBe(false);
    // Phone by the bed, the inhaler by Lara's mattress, then out through the bedroom door to the kitchen.
    const route: Array<Array<[number, number]>> = [[[6.4, 2.1]], [[9.4, 4.4]], [[6, 5], [6, 10.6], [10.2, 10.6], [10.2, 8.6]]];
    for (const legs of route) {
      for (const [x, y] of legs) walkTo(w, x, y, 8);
      for (let i = 0; i < 90; i++) w.update(1 / 60, 0, 0, false);
    }
    expect(w.found).toBe(3);
    expect(w.tasks.i).toBeGreaterThan(0);
    expect(w.exitOpen).toBe(false);
    expect(w.zombies.filter((z) => z.active)).toHaveLength(0);
    // Played on to the end, she is the last thing between him and the door.
    const q = new FootWorld(7, FLAT);
    let names = 0;
    const bot = new FootBot(q, BRISK, 7);
    for (let i = 0; i < 60 * 120 && !q.escaped; i++) {
      bot.update();
      if (q.zombies.some((z) => z.active && z.name === 'Desai aunty')) names++;
      if (names === 1) expect(q.tasks.i).toBe(FLAT.tasks!.length - 1);
      q.clearEvents();
    }
    expect(q.escaped).toBe(true);
    expect(names).toBeGreaterThan(0);
  });

  it('the stairwell opens at the far end', () => {
    const w = new FootWorld(3, STAIRWELL);
    expect(w.exitOpen).toBe(false);
    expect(w.y).toBeLessThan(3);
    // Its dead are asleep until something wakes them.
    expect(w.zombies.filter((z) => z.active).every((z) => z.asleep)).toBe(true);
    const r = playFoot(w, STEADY, 3);
    expect(r.done, r.at).toBe(true);
    expect(w.y).toBeGreaterThan(STAIRWELL.depth - 2);
  });

  it('the parking: nothing new comes in until the shutter is cranked, and the way out is at the back', () => {
    expect(APARTMENT.exitBack).toBe(true);
    const w = new FootWorld(5, APARTMENT);
    expect(w.y).toBeLessThan(3);
    const active = (): number => w.zombies.filter((z) => z.active).length;
    const before = active();
    // Stand still with the zombies cleared out of reach: nothing new comes in yet.
    for (const z of w.zombies) z.active = false;
    for (let i = 0; i < 600; i++) w.update(1 / 60, 0, 0, false);
    expect(active()).toBe(0);
    expect(before).toBeGreaterThan(0);
    // With the keys found, the noise of the crank calls them in from the far end.
    w.found = 1;
    w.update(1 / 60, 0, 0, false);
    const crank = w.tasks.target()!;
    w.x = crank.x;
    w.y = crank.y - 0.9;
    for (let i = 0; i < 300 && w.alive; i++) w.update(1 / 60, 0, 0, false);
    expect(active()).toBeGreaterThan(0);
  });

  it('moves a v6 story along so it stays at the same place', () => {
    const v6 = { v: 6, campaign: { started: true, camp: 'nashik', node: 5, fuel: 1, helpers: 0, kindness: 0, crew: [], kills: 0, endings: [] } };
    expect(parseSave(JSON.stringify(v6)).campaign.node).toBe(5 + PROLOGUE_SHIFT);
    const fresh = { v: 6, campaign: { started: true, camp: null, node: 0, fuel: 1, helpers: 0, kindness: 0, crew: [], kills: 0, endings: [] } };
    expect(parseSave(JSON.stringify(fresh)).campaign.node).toBe(0);
  });
});
