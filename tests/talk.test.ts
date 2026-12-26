import { describe, expect, it } from 'vitest';
import { driveBeats } from '../src/data/beats';
import { CAMP_ORDER, CAMPS, legMetres, type Line } from '../src/data/campaign';
import { Talk } from '../src/systems/talk';

const L = (text: string): Line => ({ who: 'raj', text });

/** Runs the strip for so long: what came up, and when. */
function hear(talk: Talk, sec: number, out: Array<[number, string]>, from = 0): void {
  for (let t = 0; t < sec; t += 0.05) {
    const l = talk.step(0.05);
    if (!l) continue;
    out.push([from + t, l === 'end' ? '' : l.text]);
    if (l !== 'end') talk.hold(4);
  }
}

describe('What is said while Raj plays', () => {
  it('leaves out what is still to be said about a job that is done, and says what comes next at once', () => {
    const talk = new Talk();
    const out: Array<[number, string]> = [];
    talk.add([L('I cannot see my feet.'), L('Give me a minute.')], 'job', 0.6);
    hear(talk, 3, out);
    // The fuse box is done before Raj has got round to saying that he will do it.
    talk.over('job');
    talk.add([L('Feet on the stairs.')], 'job', 0.6);
    hear(talk, 6, out, 3);
    expect(out.map((x) => x[1])).toEqual(['I cannot see my feet.', 'Feet on the stairs.', '']);
    expect(out[1]![0]).toBeLessThan(3.4);
  });

  it('says it all while the job is still to be done', () => {
    const talk = new Talk();
    const out: Array<[number, string]> = [];
    talk.add([L('a'), L('b')], 'job', 0.6);
    hear(talk, 10, out);
    expect(out.map((x) => x[1])).toEqual(['a', 'b', '']);
  });

  it('never only flashes a line up, and skips one that has stopped being true', () => {
    const talk = new Talk();
    const out: Array<[number, string]> = [];
    let clinging = true;
    talk.add([L('a')], 'job', 0);
    talk.add([L('One is on my door!')], null, 0, () => clinging);
    hear(talk, 0.2, out);
    talk.over('job');
    clinging = false;
    talk.add([L('b')], 'job');
    hear(talk, 3, out, 0.2);
    expect(out.map((x) => x[1])).toEqual(['a', 'b']);
    expect(out[1]![0] - out[0]![0]).toBeGreaterThan(1);
  });

  it('keeps every line of every drive close to where it belongs', () => {
    for (const camp of CAMP_ORDER) for (const n of CAMPS[camp].nodes) {
      if (n.kind !== 'drive') continue;
      const beats = driveBeats({ camp, place: n.place, theme: n.theme, time: n.time, crew: ['Anwar'], radio: true, seed: 4, alone: n.alone });
      const talk = new Talk();
      const due = new Map<string, number>();
      const goal = legMetres(n.km);
      let said = 0;
      let late = 0;
      const all = beats.reduce((k, b) => k + b.lines.length, 0);
      for (let t = 0, i = 0; t < goal / 24; t += 0.05) {
        while (beats[i] && beats[i]!.at * goal <= t * 24) {
          const b = beats[i++]!;
          if (b.lines.length) talk.over('road');
          b.lines.forEach((l) => due.set(l.text, t));
          talk.add(b.lines, 'road');
        }
        const l = talk.step(0.05);
        if (!l || l === 'end') continue;
        talk.hold(3.4 + l.text.length * 0.025);
        said++;
        late = Math.max(late, t - due.get(l.text)!);
      }
      expect(late, n.place).toBeLessThan(17);
      expect(said, n.place).toBeGreaterThanOrEqual(all - 2);
    }
  });
});
