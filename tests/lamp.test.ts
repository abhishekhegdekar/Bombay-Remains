import { describe, expect, it } from 'vitest';
import type { Sfx } from '../src/audio/sfx';
import { Haptics } from '../src/core/haptics';
import { LAMP_LINES, type LampMoment } from '../src/data/lamp';
import type { LampScene } from '../src/render3d/lampScene';
import { Beam, HARBOUR, LAMP, ROCKS, SHIP } from '../src/systems/beam';
import { LampPlay } from '../src/ui/lampPlay';
import { EASY, lampHand, playLamp, SURE, type Hand } from '../tools/lampBot';

const DT = 1 / 60;

describe('the lamp at Jaitapur, by its rules', () => {
  it('brings all three boats in, in about three minutes', () => {
    const { secs, knocks, done } = playLamp(SURE, 400);
    expect(done).toBe(true);
    expect(knocks).toBe(0);
    expect(secs).toBeGreaterThan(120);
    expect(secs).toBeLessThan(230);
  });

  it('forgives an unsteady hand', () => {
    const { secs, done } = playLamp(EASY, 400);
    expect(done).toBe(true);
    expect(secs).toBeLessThan(280);
  });

  it('leaves a boat where she is without a light to follow', () => {
    const g = new Beam();
    g.a = 1;
    const { x, z } = g.boat!;
    for (let t = 0; t < 20; t += DT) g.step(DT, 0, 0, false);
    expect(Math.hypot(g.boat!.x - x, g.boat!.z - z)).toBeLessThan(30);
    expect(g.boat!.state).toBe('sea');
  });

  it('burns down if nobody pumps, says so in time, and comes back', () => {
    const g = new Beam();
    let [low, out, t] = [-1, -1, 0];
    for (; t < 200 && out < 0; t += DT) {
      g.step(DT, 0, 0, false);
      if (g.events.low && low < 0) low = t;
      if (g.events.out) out = t;
      g.clearEvents();
    }
    expect(low).toBeGreaterThan(15);
    expect(out).toBeGreaterThan(low + 5);
    for (let i = 0; i < 40; i++) {
      g.step(DT, 0, 0, true);
      for (let k = 0; k < 14; k++) g.step(DT, 0, 0, false);
    }
    expect(g.tank).toBeGreaterThan(LAMP.low);
  });

  it('keeps the harbour clear of rocks, and has the ship come out of nowhere and go back there', () => {
    for (const r of ROCKS) expect(Math.hypot(r.x - HARBOUR.x, r.z - HARBOUR.z)).toBeGreaterThan(HARBOUR.r + 3);
    expect(SHIP.from).toBeGreaterThan(SHIP.near);
    expect(SHIP.to).toBeLessThan(-SHIP.near);
  });
});

function rig(): { play: LampPlay; heard: string[]; said: string[]; shown: string[] } {
  const [heard, said, shown]: [string[], string[], string[]] = [[], [], []];
  const sfx = new Proxy({}, { get: (_, name) => (...a: unknown[]) => void heard.push(`${String(name)}:${String(a[0] ?? '')}`) }) as Sfx;
  const scene = { jolt: () => undefined, play: () => undefined, restart: () => undefined } as unknown as LampScene;
  const haptics = new Haptics({ rumble: () => true, padReady: () => false, vibrate: () => true });
  const play = new LampPlay(scene, { sfx, haptics, say: (l) => void said.push(...l.map((x) => x.text)), flash: (x) => void shown.push(x), button: () => 'Press Space' });
  return { play, heard, said, shown };
}

function lead(play: LampPlay, hand: Hand, max = 400): number {
  const at = lampHand(hand, DT);
  for (let t = 0; t < max; t += DT) {
    const { x, y, pump } = at(play.beam);
    if (play.update(DT, x, y, pump, 0)) return t;
  }
  return Infinity;
}

describe('The lamp as it is played', () => {
  it('ends once the last boat is in, and has said what goes with each moment once', () => {
    const { play, heard, said, shown } = rig();
    play.restart(false);
    expect(lead(play, SURE)).toBeLessThan(240);
    expect(new Set(said).size).toBe(said.length);
    const always: LampMoment[] = ['start', 'boat1', 'caught', 'home1', 'boat2', 'mist', 'home2', 'boat3', 'ship', 'past', 'home3'];
    for (const m of always) expect(said, m).toContain(LAMP_LINES[m][0]!.text);
    expect(heard).toContain('setPiece:conch');
    expect(heard).toContain('setPiece:shipgroan');
    expect(heard).toContain('work:pump');
    expect(shown).toContain('Boat 3 of 3 is in');
    expect(play.tally()[1]).toBe('Boats 3 of 3');
    expect(play.gauge()).toBeNull();
  });

  it('a held button is one stroke after another', () => {
    const { play, heard } = rig();
    play.restart(false);
    play.beam.tank = 0.3;
    for (let i = 0; i < 60; i++) play.update(DT, 0, 0, true, 0);
    const n = heard.filter((h) => h === 'work:pump').length;
    expect(n).toBeGreaterThan(2);
    expect(n).toBeLessThan(8);
  });

  it('draws between two steps and leaves the rules where they were', () => {
    const { play } = rig();
    play.restart(false);
    for (let i = 0; i < 30; i++) play.update(DT, 1, 1, false, 0);
    const { a, r } = play.beam;
    const [x, z] = [play.beam.boats[0]!.x, play.beam.boats[0]!.z];
    let seen = 0;
    (play.scene as unknown as { play: (g: Beam) => void }).play = (g) => void (seen = g.a);
    play.draw(0.5, DT);
    expect(seen).toBeLessThan(a);
    expect([play.beam.a, play.beam.r, play.beam.boats[0]!.x, play.beam.boats[0]!.z]).toEqual([a, r, x, z]);
  });

  it('a finger pulls the light the way the picture goes', () => {
    const { play } = rig();
    play.restart(false);
    const { a } = play.beam;
    play.drag(-0.3);
    for (let i = 0; i < 90; i++) play.update(DT, 0, 0, false, 0);
    expect(play.beam.a).not.toBeCloseTo(a, 2);
  });

  it('points the compass at the boat and the harbour', () => {
    const { play } = rig();
    play.restart(false);
    for (let i = 0; i < 300; i++) play.update(DT, 0, 0, false, 0);
    const marks: Parameters<LampPlay['marks']>[0] = [];
    play.marks(marks);
    expect(marks.map((m) => m.kind)).toEqual(['goal', 'thing']);
    // The open sea is in the west.
    expect(marks[0]!.dx).toBeLessThan(0);
  });

  it('its lines fit the strip', () => {
    for (const said of Object.values(LAMP_LINES)) for (const l of said) {
      expect(l.text.length).toBeLessThan(125);
      expect(l.text).not.toMatch(/—/);
    }
  });
});
