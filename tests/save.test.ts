import { describe, expect, it } from 'vitest';
import { defaultSave, parseSave, SaveStore, type SaveData, type StorageLike } from '../src/storage/save';

class MemStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
}
class BrokenStorage implements StorageLike {
  getItem(): string | null {
    throw new Error('blocked');
  }
  setItem(): void {
    throw new Error('blocked');
  }
}

const sample = (): SaveData => ({
  ...defaultSave(),
  bestDistance: 812.5,
  bestScore: 990,
  runs: 4,
  muted: true,
  coins: 120,
  points: 4500,
  scrap: 7,
  settings: { vibration: 'light', graphics: 'low', gfxAuto: false, gfxFor: 'Some GPU', ultra: true, musicVol: 0.25, sfxVol: 1, voiceVol: 0.5, ambVol: 0.3, blood: true, tilt: false, steerWith: 'arrows', buttons: 'l', lefty: true, textSize: 'l', colourBlind: true, captions: true, reduceShake: true, lang: 'en', autoLow: false, guideSeen: true, fps: 30, showFps: true, easyFont: true, contrast: true, assist: true, sling: false, guide: false, speedo: true, res: 75, sens: 1.3, padGlyphs: 'playstation', padRumble: 'off', padDead: 0.35, driveView: 'cockpit', footView: 'third', mouseLook: false, camSpeed: 1.4, camInvert: true, footGuide: false },
  ownedMaps: ['mumbai', 'deadcity', 'bangalore'],
  selectedMap: 'bangalore',
  bestByMap: { mumbai: 990, bangalore: 40 },
});

describe('save', () => {
  it('round-trips valid data', () => {
    const s = new SaveStore(new MemStorage());
    s.save(sample());
    expect(s.load()).toEqual(sample());
  });
  it('drops Thane from older saves, and moves a player who picked it to Mumbai', () => {
    const raw = { ...sample(), ownedMaps: ['mumbai', 'thane', 'london'], selectedMap: 'thane' };
    const s = parseSave(JSON.stringify(raw));
    // (The dead city is free, so older saves have it too.)
    expect(s.ownedMaps).toEqual(['mumbai', 'deadcity', 'london']);
    expect(s.selectedMap).toBe('mumbai');
  });

  it('turns the old on and off vibration switches into strengths', () => {
    const with_ = (settings: object): SaveData['settings'] => parseSave(JSON.stringify({ ...sample(), settings })).settings;
    expect(with_({ vibration: true, padRumble: false })).toMatchObject({ vibration: 'strong', padRumble: 'off' });
    expect(with_({ vibration: 'light', padRumble: 'nonsense' })).toMatchObject({ vibration: 'light', padRumble: 'strong' });
  });

  it('keeps the campaign kill count, and starts it at zero for older saves', () => {
    const s = new SaveStore(new MemStorage());
    const d = sample();
    d.campaign = { ...d.campaign, kills: 37, crew: ['Meera'] };
    s.save(d);
    expect(s.load().campaign.kills).toBe(37);
    const old = JSON.parse(JSON.stringify(d));
    delete old.campaign.kills;
    expect(parseSave(JSON.stringify(old)).campaign.kills).toBe(0);
  });
  it('keeps story slots, the last mode and lifetime totals', () => {
    const s = new SaveStore(new MemStorage());
    const d = sample();
    d.campaign = { ...d.campaign, started: true, camp: 'south', node: 7 };
    d.slots = [null, { at: 1700000000000, campaign: d.campaign }, null];
    d.last = 'story';
    d.totals = { dist: 12345, coins: 300, kills: 40, nearMisses: 22, time: 900 };
    s.save(d);
    const back = s.load();
    expect(back.slots[1]?.campaign.node).toBe(7);
    expect(back.slots[0]).toBeNull();
    expect(back.last).toBe('story');
    expect(back.totals.dist).toBe(12345);
  });
  it('drops broken or empty slots and starts older saves with empty slots and zero totals', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    delete d.slots;
    delete d.totals;
    delete d.last;
    const back = parseSave(JSON.stringify(d));
    expect(back.slots).toEqual([null, null, null]);
    expect(back.totals.time).toBe(0);
    expect(back.last).toBeNull();
    d.slots = ['junk', { at: 5, campaign: { started: false } }, { at: 'x', campaign: { started: true, node: 3 } }, { at: 1 }];
    const b2 = parseSave(JSON.stringify(d));
    expect(b2.slots.length).toBe(3);
    expect(b2.slots[0]).toBeNull();
    expect(b2.slots[1]).toBeNull();
    expect(b2.slots[2]?.campaign.node).toBe(3);
    expect(b2.slots[2]?.at).toBe(0);
  });
  it('migrates a version 1 save', () => {
    expect(parseSave('{"v":1,"bestDistance":640.4,"runs":3,"muted":true}')).toEqual({
      ...defaultSave(), bestDistance: 640.4, bestScore: 640, runs: 3, muted: true, bestByMap: { mumbai: 640 },
    });
  });
  it('migrates a version 2 save, keeping progress and starting an empty wallet', () => {
    expect(parseSave('{"v":2,"bestDistance":300,"bestScore":410,"runs":9,"muted":false}')).toEqual({
      ...defaultSave(), bestDistance: 300, bestScore: 410, runs: 9, bestByMap: { mumbai: 410 },
    });
  });
  it('migrates a version 3 save and ignores a pick the player does not own', () => {
    const v3 = '{"v":3,"bestScore":77,"coins":50,"selectedMap":"bangalore"}';
    expect(parseSave(v3)).toEqual({ ...defaultSave(), bestScore: 77, coins: 50, bestByMap: { mumbai: 77 } });
  });
  it('resets corrupted or unknown data without throwing', () => {
    expect(parseSave('{not json')).toEqual(defaultSave());
    expect(parseSave('null')).toEqual(defaultSave());
    expect(parseSave('{"v":99,"bestDistance":5}')).toEqual(defaultSave());
    expect(parseSave('{"v":4,"bestDistance":-3,"coins":"x","settings":"bad","ownedMaps":"x"}')).toEqual(defaultSave());
  });
  it('keeps working in memory when storage is blocked', () => {
    const s = new SaveStore(new BrokenStorage());
    s.save({ ...defaultSave(), bestDistance: 100 });
    expect(s.load().bestDistance).toBe(100);
  });
});

describe('Blood setting', () => {
  it('is off unless the player turns it on', () => {
    expect(parseSave(JSON.stringify({ v: 6 })).settings.blood).toBe(false);
    expect(parseSave(JSON.stringify({ v: 6, settings: { blood: true } })).settings.blood).toBe(true);
  });
});

describe('display and control settings', () => {
  it('keeps a fixed resolution and clamps sensitivity', () => {
    const d = defaultSave();
    const raw = { ...d, settings: { ...d.settings, res: 50, sens: 9 } };
    const s = parseSave(JSON.stringify(raw)).settings;
    expect(s.res).toBe(50);
    expect(s.sens).toBe(1.5);
  });
  it('falls back to Auto and 1 for anything unknown', () => {
    const d = defaultSave();
    const raw = { ...d, settings: { ...d.settings, res: 33, sens: 'fast' } };
    const s = parseSave(JSON.stringify(raw)).settings;
    expect(s.res).toBe('auto');
    expect(s.sens).toBe(1);
  });

  it('remembers where they are inside a stop, and throws away nonsense', () => {
    const d = defaultSave();
    d.campaign = { ...d.campaign, started: true, node: 4, mid: { node: 4, task: { i: 3, k: [0.4], x: 5.2, y: 24, found: 1 }, hp: 62, scrap: 8, seed: 77 } };
    expect(parseSave(JSON.stringify(d)).campaign.mid).toEqual(d.campaign.mid);
    d.campaign.mid = { node: 4, metres: 1200, fuel: 0.5 };
    expect(parseSave(JSON.stringify(d)).campaign.mid).toEqual(d.campaign.mid);
    const odd = JSON.parse(JSON.stringify(d)) as { campaign: Record<string, unknown> };
    odd.campaign.mid = 'here';
    expect(parseSave(JSON.stringify(odd)).campaign.mid).toBeUndefined();
  });
});
