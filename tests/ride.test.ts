import { describe, expect, it } from 'vitest';
import type { Sfx } from '../src/audio/sfx';
import { Haptics } from '../src/core/haptics';
import { ROPE_LINES, type RopeMoment } from '../src/data/rope';
import type { RopeScene } from '../src/render3d/ropeScene';
import { CLOUD, onRim, wireY } from '../src/render3d/ropeSite';
import { BLOWS, CABIN, DOCK, GAP, PYLONS, REACH, Ride, SPAN } from '../src/systems/ride';
import { RopePlay } from '../src/ui/ropePlay';
import { LOOSE, playRide, rideHand, STEADY, type Rider } from '../tools/rideBot';

const DT = 1 / 60;
const run = (g: Ride, secs: number, x = 0, y = 0, act = false): void => {
  for (let t = 0; t < secs; t += DT) g.step(DT, x, y, act);
};

describe('the ropeway at Tiger Point, by its rules', () => {
  it('is out and home again in two to three minutes', () => {
    const { secs, hp, strands, done, seen } = playRide(STEADY);
    expect(done).toBe(true);
    expect(secs).toBeGreaterThan(110);
    expect(secs).toBeLessThan(190);
    expect(hp).toBeGreaterThan(70);
    expect(strands).toBe(3);
    expect(seen).toMatchObject({ there: 1, over: 1, blow1: BLOWS, free: 1, board: 1, clear: 1, last: 1, dock: 1 });
  });

  it('forgives a loose hand, and even nobody at all: the harness holds', () => {
    expect(playRide(LOOSE).done).toBe(true);
    const none = playRide(null);
    expect(none.done).toBe(true);
    expect(none.hp).toBeGreaterThanOrEqual(8);
    expect(none.hp).toBeLessThan(playRide(STEADY).hp);
  });

  it('is kinder with the assist on', () => {
    const [plain, easy] = [playRide(null), playRide(null, 600, true)];
    expect(easy.done).toBe(true);
    expect(easy.seen.slip ?? 0).toBeLessThanOrEqual(plain.seen.slip ?? 0);
    expect(easy.strands).toBeGreaterThanOrEqual(plain.strands);
  });

  it('swings further when he leans with the swing, and less when he leans against it', () => {
    const [free, against] = [new Ride(), new Ride()];
    for (const g of [free, against]) g.swing = 0.4;
    let [a, b] = [0, 0];
    for (let t = 0; t < 6; t += DT) {
      free.step(DT, 0, 0, false);
      against.step(DT, -Math.sign(against.spin), 0, false);
      if (t > 3) [a, b] = [Math.max(a, Math.abs(free.swing)), Math.max(b, Math.abs(against.swing))];
    }
    expect(b).toBeLessThan(a * 0.6);
  });

  it('is thrown back by a pylon he swings into, and passes it hanging straight', () => {
    const g = new Ride();
    Object.assign(g, { s: PYLONS[1] - 1.6, v: 2.5, swing: 0.3 });
    run(g, 0.5, 0, 1);
    expect(g.events.strike).toBe(true);
    expect(g.s).toBeLessThan(PYLONS[1]);
    const h = new Ride();
    Object.assign(h, { s: PYLONS[1] - 1.6, v: 2.5, swing: 0 });
    run(h, 1.5, 0, 1);
    expect(h.events.strike).toBe(false);
    expect(h.s).toBeGreaterThan(PYLONS[1]);
  });

  it('lets the dead on the first pylon reach him only when he does not lean away', () => {
    const [idle, away] = [new Ride(), new Ride()];
    for (const g of [idle, away]) Object.assign(g, { s: PYLONS[0] - 1, swing: g === away ? 0.12 : -0.05 });
    expect(idle.reached).toBe(true);
    expect(away.reached).toBe(false);
  });

  it('steps across only when the two of them swing together', () => {
    const g = new Ride();
    Object.assign(g, { phase: 'step', s: CABIN - REACH, swing: 0.4, hang: 0 });
    g.step(DT, 0, 0, true);
    expect([g.phase, g.events.wide]).toEqual(['step', true]);
    Object.assign(g, { stuck: 0, swing: 0, spin: 0, hang: GAP / 2 });
    g.step(DT, 0, 0, true);
    expect([g.phase, g.events.over]).toEqual(['clamp', true]);
  });

  it('eats the wire when he hurries it home, but never the last strand', () => {
    const g = new Ride();
    Object.assign(g, { phase: 'back', s: 194 });
    let least = 3;
    while (!g.done && g.t < 200) {
      g.step(DT, 0, 1, true);
      least = Math.min(least, g.strands);
    }
    expect(g.done).toBe(true);
    expect(least).toBe(1);
  });

  it('hangs its wire over the valley, clear of the cloud, from rock to rock', () => {
    expect(onRim(0, 6)).toBeGreaterThan(0);
    for (const s of [...PYLONS, CABIN]) expect(onRim(0, -s)).toBeLessThan(-20);
    for (let s = 0; s <= SPAN; s += 5) expect(wireY(s)).toBeGreaterThan(CLOUD + 20);
    expect(Math.abs(wireY(PYLONS[0] - 0.01) - wireY(PYLONS[0]))).toBeLessThan(0.05);
  });
});

function rig(): { play: RopePlay; heard: string[]; said: string[]; shown: string[] } {
  const [heard, said, shown]: [string[], string[], string[]] = [[], [], []];
  const sfx = new Proxy({}, { get: (_, name) => (...a: unknown[]) => void heard.push(`${String(name)}:${String(a[0] ?? '')}`) }) as Sfx;
  const scene = { jolt: () => undefined, play: () => undefined, restart: () => undefined } as unknown as RopeScene;
  const haptics = new Haptics({ rumble: () => true, padReady: () => false, vibrate: () => true });
  const play = new RopePlay(scene, { sfx, haptics, say: (l) => void said.push(...l.map((x) => x.text)), flash: (x) => void shown.push(x), button: () => 'Press Space' });
  return { play, heard, said, shown };
}

function ride(play: RopePlay, r: Rider, max = 400): number {
  const at = rideHand(r);
  for (let t = 0; t < max; t += DT) {
    const { x, y, act } = at(play.ride);
    if (play.update(DT, x, y, act, 0)) return t;
  }
  return Infinity;
}

describe('The ropeway as it is played', () => {
  it('ends once they are in, and has said what goes with each moment once', () => {
    const { play, heard, said, shown } = rig();
    play.restart(false);
    expect(ride(play, STEADY)).toBeLessThan(200);
    expect(new Set(said).size).toBe(said.length);
    const always: RopeMoment[] = ['start', 'warn', 'near1', 'past1', 'near2', 'there', 'over', 'half', 'free', 'home2', 'board', 'clear', 'last'];
    for (const m of always) expect(said, m).toContain(ROPE_LINES[m][0]!.text);
    for (const h of ['work:crank', 'setPiece:gust', 'setPiece:winch', 'work:brake', 'hit:axe', 'setPiece:strand']) expect(heard).toContain(h);
    expect(shown).toContain('The brake is off. Hold on!');
    expect(play.gauge()).toBeNull();
    expect(play.tally()[0]).toBe('0 m');
  });

  it('says so when a strand goes', () => {
    const { play, said, shown } = rig();
    play.restart(false);
    Object.assign(play.ride, { phase: 'back', s: 194, strain: 0.99 });
    for (let i = 0; i < 240; i++) play.update(DT, 0, 1, false, 0);
    expect(said).toContain(ROPE_LINES.ping1[0]!.text);
    expect(shown).toContain('A strand of the wire has parted!');
    expect(play.tally()[1]).toBe('Strands 2 of 3');
  });

  it('tells the picture what happened since it last drew, however many steps that was', () => {
    const { play } = rig();
    play.restart(false);
    Object.assign(play.ride, { phase: 'clamp', s: CABIN });
    const seen: boolean[] = [];
    (play.scene as unknown as { play: (g: Ride) => void }).play = (g) => void seen.push(g.events.blow1);
    play.update(DT, 0, 0, true, 0);
    play.update(DT, 0, 0, false, 0);
    play.draw(0.5, DT);
    play.draw(0.6, DT);
    expect(seen).toEqual([true, false]);
  });

  it('draws between two steps and leaves the rules where they were', () => {
    const { play } = rig();
    play.restart(false);
    for (let i = 0; i < 60; i++) play.update(DT, 1, 1, false, 0);
    const { s, swing } = play.ride;
    let at = 0;
    (play.scene as unknown as { play: (g: Ride) => void }).play = (g) => void (at = g.s);
    play.draw(0.5, DT);
    expect(at).toBeLessThan(s);
    expect([play.ride.s, play.ride.swing]).toEqual([s, swing]);
  });

  it('leans the way a finger goes', () => {
    const { play } = rig();
    play.restart(false);
    // (A drag to the right is a turn to the left, as the camera has it.)
    play.drag(-0.2);
    for (let i = 0; i < 12; i++) play.update(DT, 0, 0, false, 0);
    expect(play.ride.lean).toBeGreaterThan(0.1);
  });

  it('has a button only when there is something to do with it, and says what', () => {
    const { play } = rig();
    play.restart(false);
    expect(play.canAct).toBe(false);
    play.ride.phase = 'step';
    expect([play.canAct, play.actWord]).toEqual([true, 'Step']);
    play.ride.phase = 'clamp';
    expect([play.canAct, play.actWord]).toEqual([true, 'Hit']);
    play.ride.phase = 'back';
    expect(play.canAct).toBe(false);
    play.ride.aboard = 1;
    expect(play.canAct).toBe(true);
  });

  it('points the compass out west to the cabin, and back east to the station', () => {
    const { play } = rig();
    play.restart(false);
    const marks: Parameters<RopePlay['marks']>[0] = [];
    play.marks(marks);
    expect(marks.map((m) => m.kind)).toEqual(['goal', 'dead']);
    expect(marks[0]!.dx).toBeLessThan(0);
    marks.length = 0;
    Object.assign(play.ride, { phase: 'back', s: DOCK + 60 });
    play.marks(marks);
    expect([marks[0]!.kind, marks[0]!.dx]).toEqual(['exit', 60]);
  });

  it('its lines fit the strip', () => {
    for (const said of Object.values(ROPE_LINES)) for (const l of said) {
      expect(l.text.length).toBeLessThan(125);
      expect(l.text).not.toMatch(/—/);
    }
  });
});
