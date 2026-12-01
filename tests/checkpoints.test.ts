import { describe, expect, it } from 'vitest';
import { CAMPS, type SceneBg } from '../src/data/campaign';
import { CHECKPOINT_SETS } from '../src/render3d/checkpoints';
import { sceneArt } from '../src/ui/portraits';

describe('checkpoints', () => {
  it('every survivor is met at a place of their own', () => {
    const seen = new Map<SceneBg, string>();
    for (const camp of Object.values(CAMPS)) {
      for (const n of camp.nodes) {
        if (n.kind !== 'scene' || !n.scene.choice?.prompt.startsWith('What do you do about')) continue;
        const bg = n.scene.bg;
        expect(CHECKPOINT_SETS, `${n.place} uses a shared set`).toContain(bg);
        expect(seen.has(bg), `${n.place} and ${seen.get(bg)} share the ${bg} set`).toBe(false);
        seen.set(bg, n.place);
      }
    }
    expect(seen.size).toBe(6);
  });

  it('every backdrop has 2D art for Low graphics', () => {
    const all: SceneBg[] = ['night', 'building', 'garage', 'radio', 'toll', 'road', 'ghat', 'pump', 'camp', 'dawn', ...CHECKPOINT_SETS];
    const arts = new Set<string>();
    for (const bg of all) {
      const svg = sceneArt(bg);
      // A sky gradient with two real stops, and some art on it.
      expect(svg, bg).not.toContain('undefined');
      expect(svg.length, bg).toBeGreaterThan(1500);
      arts.add(svg.replace(/sk-\w+|sa-[a-z]+-\w+/g, ''));
    }
    expect(arts.size).toBe(all.length);
  });
});
