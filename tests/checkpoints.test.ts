import { describe, expect, it } from 'vitest';
import { CAMPS, type SceneBg, type TimeOfDay } from '../src/data/campaign';
import { stageTime } from '../src/systems/staging';
import { CHECKPOINT_SETS } from '../src/render3d/checkpoints';
import { STORY_SETS } from '../src/render3d/storySets';
import { doorBed } from '../src/audio/places';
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
    const all: SceneBg[] = ['night', 'building', 'garage', 'radio', 'toll', 'road', 'ghat', 'pump', 'camp', 'dawn', 'ride', ...CHECKPOINT_SETS, ...STORY_SETS];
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

describe('the doors of the longer stops', () => {
  it('stand where the mission is, before it and after it', () => {
    const want: Record<string, SceneBg> = {
      'Igatpuri tunnel': 'tunnel', 'Kamshet tunnel': 'tunnel', 'Karbude rail tunnel': 'rail', 'Parola farmhouse': 'farm',
      'Rathod wada, Satara': 'wada', 'Wrestling hall, Kolhapur': 'hall', 'Villa by the beach, Siolim': 'villa',
      'Girna riverbank, Malegaon': 'riverbank', 'Krishna river ghat, Karad': 'riverbank', 'Ganpatipule beach': 'beach', 'Jaitapur lighthouse': 'headland',
    };
    const met = new Set<string>();
    for (const camp of Object.values(CAMPS)) {
      const at = (i: number): SceneBg | null => { const n = camp.nodes[i]; return n?.kind === 'scene' ? n.scene.bg : null; };
      camp.nodes.forEach((n, i) => {
        if (n.kind !== 'foot' || !want[n.place]) return;
        met.add(n.place);
        expect(at(i - 1), `${n.place}, before`).toBe(want[n.place]);
        // Raj drives on from Igatpuri before he stops at the blue house.
        expect(at(i + 1), `${n.place}, after`).toBe(n.place === 'Igatpuri tunnel' ? 'bluehouse' : want[n.place]);
        expect(doorBed(want[n.place]!), `${n.place} has a sound of its own`).not.toBeNull();
      });
    }
    expect([...met].sort()).toEqual(Object.keys(want).sort());
  });

  it('the hour runs on from the road to the scene, the mission and the road again', () => {
    // Inside there is no telling the time.
    const inside = new Set(['mall', 'tunnel', 'ward', 'flat', 'apartment', 'stairwell']);
    const order: TimeOfDay[] = ['dawn', 'day', 'dusk', 'night'];
    for (const camp of Object.values(CAMPS)) {
      let last: TimeOfDay | null = null;
      let place = '';
      for (const n of camp.nodes) {
        // Days pass at the camp.
        if (n.kind === 'hub') last = null;
        const now: TimeOfDay | null = n.kind === 'drive' ? n.time
          : n.kind === 'foot' ? (inside.has(n.level.layout) ? null : n.level.time ?? 'night')
          : n.kind === 'scene' && n.scene.bg !== 'garage' && n.scene.bg !== 'building' ? n.scene.time ?? stageTime(n.scene.bg, last) : null;
        if (!now) continue;
        // The same hour, or the next one round the clock.
        if (last) expect([last, order[(order.indexOf(last) + 1) % 4]], `${place} (${last}) to ${n.kind} ${'place' in n ? n.place : ''} (${now})`).toContain(now);
        [last, place] = [now, `${n.kind} ${'place' in n ? n.place : ''}`];
      }
    }
  });
});
