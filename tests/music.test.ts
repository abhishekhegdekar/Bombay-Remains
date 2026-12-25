import { describe, expect, it } from 'vitest';
import { clipNames, hasClip } from '../src/audio/clips';
import { PLAYLISTS, TURN, fadeFor, inDanger, playlistFor } from '../src/audio/tracks';
import credits from '../CREDITS.md?raw';
import pieces from '../tools/audio-library/music.json';
import beds from '../tools/audio-library/beds.json';
import sources from '../tools/audio-library/SOURCES.md?raw';
import sounds from '../tools/audio-library/sounds.json';
import { LEVEL, RECORDED } from '../src/audio/takes';

describe('music', () => {
  it('has every piece it asks for, and ships none it never plays', () => {
    const wanted = [...new Set(Object.values(PLAYLISTS).flat())].sort();
    expect(clipNames().filter((n) => n.startsWith('music/')).map((n) => n.slice(6)).sort()).toEqual(wanted);
    // Each can be made again from its source, and is credited.
    expect(Object.keys(pieces).sort()).toEqual(wanted);
    for (const [title, by] of Object.values(pieces) as Array<[string, string]>) {
      expect(credits, title).toContain(title);
      expect(credits, by).toContain(by);
    }
  });

  it('is calm everywhere but in real danger', () => {
    expect(playlistFor('menu', 'zombie', false)).toBe('menu');
    expect(playlistFor('menu', 'scene', false)).toBe('rest');
    expect(playlistFor('run', 'camp', true)).toBe('rest');
    expect(playlistFor('run', 'mumbai', true)).toBe('city');
    expect(playlistFor('run', 'night', false)).toBe('night');
    expect(playlistFor('run', 'night', true)).toBe('danger');
    expect(playlistFor('run', 'stealth', false)).toBe('foot');
    expect(playlistFor('off', 'mumbai', false)).toBeNull();
  });

  it('does not flicker between calm and danger', () => {
    expect(inDanger(false, TURN.on - 0.01, 99)).toBe(false);
    expect(inDanger(false, TURN.on, 0)).toBe(true);
    expect(inDanger(true, 0.5, 99)).toBe(true);
    expect(inDanger(true, 0, 1)).toBe(true);
    expect(inDanger(true, 0.1, TURN.hold)).toBe(false);
    expect(fadeFor('night', 'danger')).toBeLessThan(fadeFor('danger', 'night'));
  });
});

describe('recorded effects', () => {
  it('every layer has a clip and every effect a level', () => {
    for (const [event, layers] of Object.entries(RECORDED)) {
      expect(LEVEL[event], event).toBeGreaterThan(0);
      for (const p of layers) expect(hasClip(`sfx/${p.key}-1`), `${event}: ${p.key}`).toBe(true);
    }
  });

  it('ships no clip that nothing plays, and none without a free source', () => {
    const used = new Set(Object.values(RECORDED).flat().map((p) => p.key));
    const made = clipNames().filter((n) => n.startsWith('sfx/')).map((n) => n.slice(4).replace(/-\d+$/, ''));
    expect([...new Set(made)].filter((k) => !used.has(k) && !/^(zombie|dog)-/.test(k))).toEqual([]);
    expect(Object.keys(sounds).sort()).toEqual([...new Set(made)].sort());
    expect(Object.keys(beds).sort()).toEqual(clipNames().filter((n) => n.startsWith('bed/')).map((n) => n.slice(4)).sort());
    const ids = [...Object.values(sounds).flat(), ...Object.values(beds).flatMap((b) => b.layers)].map((x) => (x as unknown[])[0] as string);
    for (const id of new Set(ids)) expect(sources, id).toContain(`freesound.org/s/${id}/`);
  });

  it('has several pieces for every mood that lasts, and backgrounds too long to know by heart', () => {
    for (const k of ['menu', 'city', 'day', 'foot', 'danger'] as const) expect(PLAYLISTS[k].length, k).toBeGreaterThanOrEqual(4);
    for (const [name, b] of Object.entries(beds)) expect(b.seconds, name).toBeGreaterThanOrEqual(45);
  });
});
