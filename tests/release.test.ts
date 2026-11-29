import { describe, expect, it } from 'vitest';
import { PerfWatch, PERF_BUDGET } from '../src/systems/perf';
import { HINDI_COUNT, setLang, t } from '../src/i18n';
import { defaultSave, exportSave, importSave, parseSave, SaveStore, type StorageLike } from '../src/storage/save';

class Mem implements StorageLike {
  readonly m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
}

describe('Release basics', () => {
  it('drops to Low once after sustained slow frames, never during the grace period or on fast devices', () => {
    const fast = new PerfWatch();
    for (let i = 0; i < 60 * 30; i++) expect(fast.feed(1 / 60, true)).toBe(false);
    const slow = new PerfWatch();
    let fired = 0;
    let at = 0;
    for (let i = 0; i < 30 * 30; i++) if (slow.feed(1 / 25, true)) { fired++; at = i / 25; }
    expect(fired).toBe(1);
    expect(at).toBeGreaterThan(PERF_BUDGET.grace + PERF_BUDGET.slowFor - 1);
    // Menus do not count.
    const idle = new PerfWatch();
    for (let i = 0; i < 30 * 30; i++) expect(idle.feed(1 / 20, false)).toBe(false);
  });

  it('translates menus to Hindi and falls back to English for unknown text', () => {
    expect(HINDI_COUNT).toBeGreaterThan(50);
    setLang('hi');
    expect(t('Free Run')).not.toBe('Free Run');
    expect(t('Something new')).toBe('Something new');
    setLang('en');
    expect(t('Free Run')).toBe('Free Run');
  });

  it('exports and imports a save, and rejects files that are not saves', () => {
    const s = defaultSave();
    s.coins = 4321;
    s.settings.lang = 'hi';
    const back = importSave(exportSave(s));
    expect(back?.coins).toBe(4321);
    expect(back?.settings.lang).toBe('hi');
    expect(importSave('{"hello":1}')).toBeNull();
    expect(importSave('not json')).toBeNull();
  });

  it('keeps a backup and falls back to it when the save is damaged', () => {
    const mem = new Mem();
    const store = new SaveStore(mem);
    const a = defaultSave();
    a.coins = 10;
    store.save(a, 0);
    a.coins = 20;
    store.save(a, 120_000);
    // The backup holds the earlier save; now damage the main one.
    mem.setItem('pothole-dash.save', '{"v":7,"coins":');
    const loaded = new SaveStore(mem).load();
    expect(loaded.coins).toBe(10);
  });

  it('remembers the chapters reached for chapter select', () => {
    const s = defaultSave();
    s.chapters = { '': 1, north: 4 };
    const back = parseSave(JSON.stringify({ ...s, chapters: { ...s.chapters, south: 99, bad: 'x' } }));
    expect(back.chapters).toEqual({ '': 1, north: 4, south: 6, bad: 0 });
  });
});
