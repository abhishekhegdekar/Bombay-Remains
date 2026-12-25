import { describe, expect, it } from 'vitest';
import { campaignNodes, OPENING_LINE } from '../src/data/campaign';
import { FLAT_MISSION } from '../src/data/footMissions';
import { BEATS, BED, PHONE_AT, type Beat } from '../src/render3d/blocking';
import { PARKED_POLICE, PATROL, patrolAt, STREET_WALKERS, walkerAt } from '../src/render3d/openingStreet';
import { LOOKS, NIGHT_LOOKS } from '../src/render3d/familyLooks';

/** How far a point is from the car's sides, 0 inside it. */
const fromCar = (x: number, z: number, cx: number, cz: number): number => Math.hypot(Math.max(0, Math.abs(x - cx) - PATROL.halfW), Math.max(0, Math.abs(z - cz) - PATROL.halfL));

describe('the street in the opening', () => {
  it('the patrol car never touches one of the infected, or the cars parked across the road', () => {
    let passed = 0;
    for (let t = 0; t < 27; t += 0.01) {
      const car = patrolAt(t);
      if (!car) continue;
      passed++;
      STREET_WALKERS.forEach((_, i) => {
        const w = walkerAt(i, t);
        // Half a body's width, and a hand's breadth to spare.
        expect(fromCar(w.x, w.z, car.x, car.z), `walker ${i} at ${t.toFixed(2)}`).toBeGreaterThan(0.4);
      });
      for (const [x, z] of PARKED_POLICE) expect(Math.abs(x - car.x) > PATROL.halfW * 2 + 0.3 || Math.abs(z - car.z) > PATROL.halfL * 2).toBe(true);
    }
    expect(passed).toBeGreaterThan(500);
  });

  it('they shuffle on until it has gone by, then come round and go after it, never jumping or walking through each other', () => {
    STREET_WALKERS.forEach((w, i) => {
      let last = walkerAt(i, 0);
      for (let t = 0.05; t < 18; t += 0.05) {
        const now = walkerAt(i, t);
        expect(Math.hypot(now.x - last.x, now.z - last.z), `${i} at ${t.toFixed(2)}`).toBeLessThan(0.05 * 5);
        expect(Math.abs(now.face - last.face)).toBeLessThan(0.25);
        last = now;
      }
      expect(Math.cos(walkerAt(i, 18).face), `${w.kind} ${i} faces the way it went`).toBeGreaterThan(0.99);
    });
    for (let t = 0; t < 16; t += 0.1) for (let i = 0; i < STREET_WALKERS.length; i++) for (let j = 0; j < i; j++) {
      const [a, b] = [walkerAt(i, t), walkerAt(j, t)];
      expect(Math.hypot(a.x - b.x, a.z - b.z), `${i} and ${j} at ${t.toFixed(1)}`).toBeGreaterThan(0.6);
    }
  });
});

describe('the first scene at home', () => {
  const first = campaignNodes(null)[0]!;
  const lines = first.kind === 'scene' ? first.scene.lines : [];
  const beat = (i: number): Beat => BEATS[lines[i]!.beat!];

  it('has a place for everyone on every line, and starts with the line the opening speaks', () => {
    expect(lines[0]).toBe(OPENING_LINE);
    for (const l of lines) expect(l.beat && BEATS[l.beat], l.text).toBeTruthy();
  });

  it('Raj is asleep until Tanvi wakes him, and on his feet only when he says what to pack', () => {
    const hold = (i: number): string => beat(i).raj?.hold ?? 'stand';
    const at = (part: string): number => lines.findIndex((l) => l.text.includes(part));
    for (let i = 0; i < at('Wake up'); i++) expect(hold(i), lines[i]!.text).toBe('asleep');
    expect(hold(at('Wake up'))).toBe('waking');
    expect(hold(at('Papa, someone'))).toBe('edge');
    expect(hold(at('Phone. Torch.'))).toBe('stand');
    // Whoever speaks is in the picture.
    for (const [i, l] of lines.entries()) if (l.who === 'raj' || l.who === 'tanvi' || l.who === 'lara') expect(beat(i)[l.who], l.text).toBeTruthy();
  });

  it('the phone is by the bed, not in his hand, and he is sent to fetch it', () => {
    expect(beat(1).phone).toBe('rings');
    expect(Math.hypot(PHONE_AT[0] - BED.raj, PHONE_AT[2] + 0.6)).toBeLessThan(1);
    expect(FLAT_MISSION.tasks![0]!.goal).toContain('phone');
    expect(FLAT_MISSION.tasks![0]!.say![0]!.text).toContain('Your phone is by the bed');
  });

  it('nobody sleeps in what they travel in', () => {
    for (const who of ['raj', 'tanvi', 'lara'] as const) {
      for (const worn of ['scarf', 'satchel', 'torch', 'toolbelt', 'backpack', 'pencil'] as const) expect(NIGHT_LOOKS[who].extras ?? [], who).not.toContain(worn);
      expect(NIGHT_LOOKS[who].top).not.toBe(LOOKS[who].top);
      expect([NIGHT_LOOKS[who].hairStyle, NIGHT_LOOKS[who].skin, NIGHT_LOOKS[who].height]).toEqual([LOOKS[who].hairStyle, LOOKS[who].skin, (LOOKS[who] as { height?: number }).height]);
    }
  });
});
