import { describe, expect, it } from 'vitest';
import { ANNOUNCE_AT, ARRIVAL_AT, CINE_CUES, ESCAPE_AT, GATES_AT, OPENING_AT, RAIN_AT, cineBed, cineMusic, cineRevs, cuesBetween, type CineName } from '../src/audio/cineScore';
import { driveRevs } from '../src/audio/mix';
import { PROLOGUE_LEN, SHOT_AT } from '../src/render3d/prologue';
import { PATROL } from '../src/render3d/openingStreet';

const KINDS = Object.keys(CINE_CUES) as CineName[];

describe('cut scene sound', () => {
  it('plays each effect once as the scene clock passes it, whatever the frame steps', () => {
    for (const kind of KINDS) {
      const heard: string[] = [];
      let last = -1;
      for (let t = 0; t <= 60; t += 0.037) {
        heard.push(...cuesBetween(kind, last, t).map((c) => `${c.at}:${c.piece}`));
        last = t;
      }
      expect(heard, kind).toEqual(CINE_CUES[kind].map((c) => `${c.at}:${c.piece}`));
    }
  });

  it('never stacks two effects in the same scene on top of each other', () => {
    for (const kind of KINDS) {
      const cues = [...CINE_CUES[kind]].sort((a, b) => a.at - b.at);
      for (let i = 1; i < cues.length; i++) expect(cues[i]!.at, kind).toBeGreaterThanOrEqual(cues[i - 1]!.at + cues[i - 1]!.len);
    }
  });

  it('keeps the opening quiet before the phones, and hears the car as it goes by', () => {
    const phones = CINE_CUES.opening.filter((c) => c.piece === 'phones');
    expect(phones[0]!.at).toBe(OPENING_AT.phones);
    for (const c of CINE_CUES.opening) {
      if (c.piece !== 'phones') expect(c.at + c.len).toBeLessThan(OPENING_AT.phones - 0.5);
      expect(c.at + c.len).toBeLessThanOrEqual(OPENING_AT.end + 0.3);
    }
    // The siren is up while the patrol car is on screen, and what it wakes is heard once it is past.
    const siren = CINE_CUES.opening.find((c) => c.piece === 'siren')!;
    const passes = PATROL.from + (0 - PATROL.z) / PATROL.speed;
    expect(siren.at).toBeLessThan(passes);
    expect(siren.at + siren.len).toBeGreaterThan(passes - 1);
  });

  it('shows the order to leave while the family is on screen, and what is at the gate after it', () => {
    expect(ANNOUNCE_AT.order).toBeGreaterThan(ANNOUNCE_AT.family);
    expect(ANNOUNCE_AT.gate - ANNOUNCE_AT.order).toBeGreaterThan(5);
    expect(ANNOUNCE_AT.turn).toBeGreaterThan(ANNOUNCE_AT.gate);
    for (const c of CINE_CUES.announce) expect(c.at + c.len).toBeLessThanOrEqual(ANNOUNCE_AT.end);
  });

  it('hears the escape on the frames it shows: the engine, the window, the barrier', () => {
    const cue = (piece: string): number => CINE_CUES.escape.find((c) => c.piece === piece)!.at;
    // The starter's last turns lead into the engine catching (0.75 s into the sound).
    expect(cue('ignite') + 0.75).toBeCloseTo(ESCAPE_AT.catch);
    expect(cue('slam')).toBeCloseTo(ESCAPE_AT.slam);
    expect(cue('crash')).toBeCloseTo(ESCAPE_AT.burst);
    for (const c of CINE_CUES.escape) expect(c.at + c.len).toBeLessThanOrEqual(ESCAPE_AT.end);
    // Every beat falls inside the shot that shows it.
    expect(ESCAPE_AT.cough).toBeGreaterThan(ESCAPE_AT.key);
    expect(ESCAPE_AT.catch).toBeGreaterThan(ESCAPE_AT.lamps);
    expect(ESCAPE_AT.catch).toBeLessThan(ESCAPE_AT.turn);
    expect(ESCAPE_AT.slam).toBeLessThan(ESCAPE_AT.wheels);
    expect(ESCAPE_AT.burst).toBeLessThan(ESCAPE_AT.road);
  });

  it('hears the camp on the frames it shows: the lamps, the gate rolling, the slam', () => {
    const at = (kind: 'arrival' | 'gates', piece: string, n = 0): number => CINE_CUES[kind].filter((c) => c.piece === piece)[n]!.at;
    expect(at('gates', 'floods')).toBeCloseTo(GATES_AT.power);
    expect(at('gates', 'gate-roll')).toBeCloseTo(GATES_AT.open);
    expect(at('gates', 'gate-roll', 1)).toBeCloseTo(GATES_AT.shut);
    expect(at('gates', 'gate-slam')).toBeCloseTo(GATES_AT.slam);
    // The gate is open before the SUV goes, and shut behind it before they climb out.
    expect(GATES_AT.parked).toBeGreaterThan(GATES_AT.opened);
    expect(GATES_AT.slam).toBeLessThan(GATES_AT.out);
    expect(ARRIVAL_AT.stop).toBeLessThan(ARRIVAL_AT.notice);
    for (const [kind, len] of [['arrival', ARRIVAL_AT.end], ['gates', GATES_AT.end]] as const) {
      for (const c of CINE_CUES[kind]) expect(c.at + c.len).toBeLessThanOrEqual(len);
    }
  });

  it('puts the prologue effects inside the scene', () => {
    for (const c of CINE_CUES.prologue) expect(c.at + c.len).toBeLessThanOrEqual(PROLOGUE_LEN);
  });

  it('lowers the music while an effect plays and under the alerts, and leaves the ending at full', () => {
    for (const kind of KINDS) {
      for (const c of CINE_CUES[kind]) expect(cineMusic(kind, c.at + 0.5), kind).toBeLessThanOrEqual(0.4);
    }
    expect(cineMusic('opening', 22)).toBeLessThan(0.3);
    expect(cineMusic('epilogue', 5)).toBe(1);
    for (const kind of KINDS) for (let t = 0; t < 40; t += 0.5) expect(cineMusic(kind, t)).toBeLessThanOrEqual(1);
  });

  it('starts the rain only over the dark city, where the siren night takes over, and has sea only at the docks and the Gateway', () => {
    for (let t = 0; t < PROLOGUE_LEN; t += 0.5) {
      const bed = cineBed('prologue', t);
      if (t < RAIN_AT) expect(bed.rain ?? 0).toBe(0);
      if (t > RAIN_AT + 4) expect(bed.rain).toBeCloseTo(cineBed('opening', 0).rain!);
      if ((bed.sea ?? 0) > 0) expect(t < SHOT_AT[1]! || (t >= SHOT_AT[4]! && t < SHOT_AT[5]!)).toBe(true);
    }
    expect(cineBed('opening', 5).rain).toBeGreaterThan(0);
  });

  it('idles a parked car and cruises a moving one, never at the red line', () => {
    expect(cineRevs(0)).toBeLessThan(0.2);
    expect(cineRevs(10)).toBeGreaterThan(cineRevs(2));
    expect(cineRevs(100)).toBeLessThanOrEqual(0.7);
  });
});

describe('engine revs while driving', () => {
  it('rise with road speed', () => {
    expect(driveRevs(0.5, 0.8, 0)).toBeGreaterThan(driveRevs(0.5, 0.2, 0));
  });

  it('swing far less within a gear than the gearbox alone, so gear changes do not wail', () => {
    // The gearbox runs 0.18 to 1 through each gear; at a steady road speed the sound moves by
    // less than a third of that.
    const swing = driveRevs(1, 0.5, 0) - driveRevs(0.18, 0.5, 0);
    expect(swing).toBeLessThan(0.3);
    expect(swing).toBeGreaterThan(0);
  });

  it('stays within 0..1', () => {
    for (const r of [0, 0.5, 1]) for (const s of [0, 0.5, 1]) for (const b of [-1, 0, 2]) {
      const v = driveRevs(r, s, b);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});
