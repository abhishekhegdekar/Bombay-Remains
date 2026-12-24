import { describe, expect, it } from 'vitest';
import { groanAt, hurtLevel, roomFor, squeals, surfaceFor, themeFor } from '../src/audio/mix';
import type { FootLayout } from '../src/systems/foot';
import { defaultSave, parseSave } from '../src/storage/save';

const LAYOUTS: FootLayout[] = ['mall', 'apartment', 'pump', 'gates', 'roadblock', 'flat', 'stairwell'];

describe('mix rules', () => {
  it('picks the stealth bed on foot, the night theme on dark Story drives and the ending theme', () => {
    expect(themeFor({ mode: 'foot', base: 'zombie', night: false, ending: false })).toBe('stealth');
    expect(themeFor({ mode: 'story', base: 'zombie', night: true, ending: false })).toBe('night');
    expect(themeFor({ mode: 'story', base: 'zombie', night: false, ending: false })).toBe('zombie');
    expect(themeFor({ mode: 'free', base: 'london', night: true, ending: false })).toBe('london');
    expect(themeFor({ mode: 'foot', base: 'zombie', night: true, ending: true })).toBe('ending');
    // Scenes and camps are quiet whatever the last drive was.
    expect(themeFor({ mode: 'story', base: 'zombie', night: true, ending: false, talking: true })).toBe('scene');
    expect(themeFor({ mode: 'foot', base: 'zombie', night: true, ending: false, camp: true })).toBe('camp');
  });

  it('every on-foot place has a surface and an echo', () => {
    for (const l of LAYOUTS) {
      expect(surfaceFor(l)).toBeTruthy();
      expect(roomFor(l)).toBeTruthy();
    }
    expect(roomFor('stairwell')).toBe('stair');
    expect(roomFor('mall')).toBe('hall');
    expect(roomFor('pump')).toBe('none');
    expect(surfaceFor('gates')).toBe('gravel');
  });

  it('muffles only when Raj is badly hurt', () => {
    expect(hurtLevel(100, 100)).toBe(0);
    expect(hurtLevel(40, 100)).toBe(0);
    expect(hurtLevel(20, 100)).toBeCloseTo(0.5);
    expect(hurtLevel(0, 100)).toBe(1);
  });

  it('places groans left or right and fades them with distance', () => {
    expect(groanAt(0, 50, 45)).toBeNull();
    const left = groanAt(-3, 5, 45)!;
    const right = groanAt(3, 5, 45)!;
    expect(left.pan).toBeLessThan(0);
    expect(right.pan).toBeGreaterThan(0);
    expect(groanAt(0, 2, 45)!.near).toBeGreaterThan(groanAt(0, 30, 45)!.near);
    expect(squeals(10, 10)).toBe(true);
    expect(squeals(5, 10)).toBe(false);
  });

  it('the save keeps the voice and ambience volumes', () => {
    const d = defaultSave();
    expect(d.settings.voiceVol).toBe(0.8);
    d.settings.voiceVol = 0.3;
    d.settings.ambVol = 0;
    const back = parseSave(JSON.stringify(d));
    expect(back.settings.voiceVol).toBe(0.3);
    expect(back.settings.ambVol).toBe(0);
  });
});
