import { describe, expect, it } from 'vitest';
import { APARTMENT, campaignNodes, FLAT, PROLOGUE_INSERTED, STAIRWELL } from '../src/data/campaign';
import { FootWorld } from '../src/systems/foot';
import { parseSave, PROLOGUE_SHIFT } from '../src/storage/save';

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

  it('the flat: the door stays shut until all three things are found, then Desai aunty comes in', () => {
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
    w.update(1 / 60, 0, 0, false);
    expect(w.zombies.filter((z) => z.active)).toHaveLength(1);
  });

  it('the stairwell opens at the far end', () => {
    const w = new FootWorld(3, STAIRWELL);
    expect(w.exitOpen).toBe(true);
    expect(w.y).toBeLessThan(3);
    w.alive = true;
    // Clear the way: no zombies, then walk down the middle.
    for (const z of w.zombies) z.active = false;
    walkTo(w, STAIRWELL.width / 2, STAIRWELL.depth - 0.5, 20);
    expect(w.escaped).toBe(true);
  });

  it('the parking: the alarm brings more only once the keys and toolbox are found, and the way out is at the back', () => {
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
    // Once the goal is met, the car alarm calls them in from the far end.
    w.found = APARTMENT.goal;
    for (let i = 0; i < 600 && w.alive; i++) w.update(1 / 60, 0, 0, false);
    expect(active()).toBeGreaterThan(0);
  });

  it('moves a v6 story along so it stays at the same place', () => {
    const v6 = { v: 6, campaign: { started: true, camp: 'nashik', node: 5, fuel: 1, helpers: 0, kindness: 0, crew: [], kills: 0, endings: [] } };
    expect(parseSave(JSON.stringify(v6)).campaign.node).toBe(5 + PROLOGUE_SHIFT);
    const fresh = { v: 6, campaign: { started: true, camp: null, node: 0, fuel: 1, helpers: 0, kindness: 0, crew: [], kills: 0, endings: [] } };
    expect(parseSave(JSON.stringify(fresh)).campaign.node).toBe(0);
  });
});
