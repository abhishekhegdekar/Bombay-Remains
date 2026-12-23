import { describe, expect, it } from 'vitest';
import { timbreOf } from '../src/audio/timbre';
import { namedLook } from '../src/render3d/stage';
import { storyLines } from '../tools/audio-lines';

describe('the murmur of a line with no recording', () => {
  const names = [...new Set(storyLines().filter((l) => l.who === 'survivor' && l.name).map((l) => l.name!))];

  it('fits the person speaking', () => {
    expect(names.length).toBeGreaterThan(30);
    const wrong: string[] = [];
    for (const name of names) {
      const look = namedLook(name);
      const t = timbreOf('survivor', name)!;
      if (!look?.sex || t.radio) continue;
      const child = (look.height ?? 1) < 0.75;
      const ok = child ? t.pitch > 260 : look.sex === 'f' ? t.pitch > 160 && t.pitch < 240 : t.pitch < 158;
      if (!ok) wrong.push(`${name}: ${look.sex} ${look.height ?? 1} at ${Math.round(t.pitch)} Hz`);
    }
    expect(wrong).toEqual([]);
  });

  it('is the same person each time, and not one voice for all', () => {
    expect(timbreOf('survivor', 'Imran')).toEqual(timbreOf('survivor', 'Imran'));
    expect(new Set(names.map((n) => Math.round(timbreOf('survivor', n)!.pitch))).size).toBeGreaterThan(12);
    expect(timbreOf('sheru')).toBeNull();
    expect(timbreOf('narrator')).toBeNull();
  });
});
