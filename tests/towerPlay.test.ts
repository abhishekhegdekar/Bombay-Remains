import { describe, expect, it } from 'vitest';
import { Haptics } from '../src/core/haptics';
import type { Sfx } from '../src/audio/sfx';
import { TOWER_LINES } from '../src/data/tower';
import type { TowerScene } from '../src/render3d/towerScene';
import { LINEMAN } from '../src/systems/climb';
import { TowerPlay } from '../src/ui/towerPlay';

/** The climb with nothing to look at or listen to: what it asks for is written down instead. */
function rig(): { play: TowerPlay; heard: string[]; said: string[]; shown: string[] } {
  const [heard, said, shown]: [string[], string[], string[]] = [[], [], []];
  const sfx = new Proxy({}, { get: (_, name) => (...a: unknown[]) => void heard.push(`${String(name)}:${String(a[0] ?? '')}`) }) as Sfx;
  const scene = { turn: () => undefined, jolt: () => undefined, climb: () => undefined, restart: () => undefined } as unknown as TowerScene;
  const haptics = new Haptics({ rumble: () => true, padReady: () => false, vibrate: () => true });
  const play = new TowerPlay(scene, { sfx, haptics, say: (l) => void said.push(...l.map((x) => x.text)), flash: (x) => void shown.push(x), button: () => 'Press Space' });
  return { play, heard, said, shown };
}

/** Plays it as somebody would: up, still while it blows, a jump at the gap, blows for the hand on his leg. */
function climbIt(play: TowerPlay, max = 400): number {
  const dt = 1 / 60;
  for (let t = 0; t < max; t += dt) {
    const c = play.climb;
    const still = c.gust !== 'none' || c.working;
    const x = c.mode === 'dish' ? (c.signal > 0.9 && c.dish > 0 ? 0 : 1) : 0;
    if (play.update(dt, x, still || c.mode === 'dish' ? 0 : 1, c.edge || c.mode === 'grab', 0)) return t;
  }
  return Infinity;
}

describe('The relay tower as it is played', () => {
  it('can be climbed to the top in about three minutes', () => {
    const { play } = rig();
    play.restart(false);
    const t = climbIt(play);
    expect(play.climb.mode).toBe('done');
    expect(t).toBeGreaterThan(70);
    expect(t).toBeLessThan(230);
  });

  it('says each thing once, when its moment comes, and is heard on the way', () => {
    const { play, heard, said, shown } = rig();
    play.restart(false);
    climbIt(play);
    expect(new Set(said).size).toBe(said.length);
    for (const m of ['start', 'box1', 'fixed1', 'wind', 'gap', 'below', 'loose', 'fixed2', 'top'] as const) expect(said, m).toContain(TOWER_LINES[m][0]!.text);
    expect(heard).toContain('setPiece:gust');
    expect(heard).toContain('zombie:attack');
    expect(heard.filter((h) => h === 'step:metal').length).toBeGreaterThan(60);
    expect(shown.some((s) => s.includes('Press Space'))).toBe(true);
  });

  it('starts over from the grass', () => {
    const { play, said } = rig();
    play.restart(false);
    climbIt(play, 60);
    play.restart(true);
    expect(play.climb.y).toBe(0);
    expect(play.climb.assist).toBe(true);
    expect(said.filter((s) => s === TOWER_LINES.start[0]!.text).length).toBe(2);
  });

  it('a held button is one blow after another', () => {
    const { play } = rig();
    play.restart(false);
    Object.assign(play.climb, { mode: 'grab', deck: LINEMAN.ladder, y: LINEMAN.y });
    for (let i = 0; i < 12; i++) play.update(1 / 60, 0, 0, true, 0);
    expect(play.climb.pulls).toBe(1);
    expect(play.gauge()).toMatchObject({ tone: 'bad', k: 0.75 });
  });

  it('its lines fit the strip', () => {
    for (const said of Object.values(TOWER_LINES)) for (const l of said) {
      expect(l.text.length).toBeLessThan(125);
      expect(l.text).not.toMatch(/—/);
    }
  });
});
