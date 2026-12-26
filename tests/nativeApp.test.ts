import { afterEach, describe, expect, it, vi } from 'vitest';
import { limitsFor } from '../src/platform/nativeApp';
import { chipLevel, qualityFor } from '../src/systems/device';
import { DynamicResolution } from '../src/systems/frameRate';
import { withSafeArea } from '../tools/safe-area';

const phone = (o: Partial<Parameters<typeof limitsFor>[0]>) => limitsFor({ saver: false, heat: 0, mode: 'standard', ...o });

describe('minding the phone', () => {
  it('holds nothing back on a cool phone', () => {
    expect(phone({})).toEqual({ fps: 60, scale: 1, why: '' });
    expect(phone({ heat: 1 })).toEqual({ fps: 60, scale: 1, why: '' });
  });
  it('draws less sharply first, and less often only when it is really hot', () => {
    expect(phone({ heat: 2 }).fps).toBe(60);
    expect(phone({ heat: 2 }).scale).toBeLessThan(1);
    expect(phone({ heat: 3 }).fps).toBe(30);
    expect(phone({ heat: 4 }).scale).toBeLessThan(phone({ heat: 3 }).scale);
  });
  it('spares the battery when asked, unless the player chose performance', () => {
    expect(phone({ saver: true }).fps).toBe(30);
    expect(phone({ mode: 'battery' }).fps).toBe(30);
    expect(phone({ saver: true, mode: 'performance' }).fps).toBe(60);
    expect(phone({ heat: 3, mode: 'performance' }).fps).toBe(30);
  });
  it('says why whenever the frame rate is held back', () => {
    for (const s of [phone({ heat: 3 }), phone({ heat: 5 }), phone({ saver: true }), phone({ mode: 'battery' })]) expect(s.why).not.toBe('');
  });
  it('keeps the sharpness under the limit until the phone is cool', () => {
    const d = new DynamicResolution();
    d.limit = 0.8;
    expect(d.feed(1 / 60, 1 / 60, true)).toBe(0.8);
    for (let i = 0; i < 60 * 40; i++) d.feed(1 / 60, 1 / 60, true);
    expect(d.scale).toBe(0.8);
    d.limit = 1;
    // Then up a step from one place to the next.
    for (let place = 0; place < 2; place++) {
      d.begin();
      for (let i = 0; i < 60 * 40; i++) d.feed(1 / 60, 1 / 60, true);
    }
    expect(d.scale).toBe(1);
  });
});

describe('graphics chips in phones', () => {
  it('knows the common ones', () => {
    expect(chipLevel('Adreno (TM) 740')).toBe('high');
    expect(chipLevel('ANGLE (Qualcomm, Adreno (TM) 650, OpenGL ES 3.2)')).toBe('high');
    expect(chipLevel('Adreno (TM) 619')).toBe('medium');
    // The Galaxy A52s: 40 to 53 frames a second on High, 57 to 60 on Medium.
    expect(chipLevel('Adreno (TM) 642L')).toBe('medium');
    expect(chipLevel('Adreno (TM) 610')).toBe('low');
    expect(chipLevel('Mali-G78 MP14')).toBe('high');
    expect(chipLevel('Mali-G57 MC2')).toBe('medium');
    expect(chipLevel('Mali-T830')).toBe('low');
    expect(chipLevel('Immortalis-G720 MC12')).toBe('high');
    expect(chipLevel('PowerVR Rogue GE8320')).toBe('low');
    expect(chipLevel('Samsung Xclipse 940')).toBe('high');
    expect(chipLevel('Samsung Xclipse 530')).toBe('medium');
    expect(chipLevel('Apple GPU')).toBeNull();
  });
  it('lets the name correct the timed test on phones', () => {
    const d = { memory: 8, cores: 8, touch: true };
    // A strong chip that had not sped up yet, and a cheap one that got through a short test.
    expect(qualityFor({ ...d, gpu: 'Adreno (TM) 740', probeMs: 11 })).toBe('high');
    expect(qualityFor({ ...d, gpu: 'Mali-G57 MC2', probeMs: 6 })).toBe('medium');
    expect(qualityFor({ ...d, gpu: 'PowerVR Rogue GE8320', probeMs: 20 })).toBe('low');
    expect(qualityFor({ ...d, gpu: 'Adreno (TM) 740', probeMs: 5, lowRam: true })).toBe('low');
    // A laptop is judged as before.
    expect(qualityFor({ ...d, touch: false, gpu: 'Adreno (TM) 610', probeMs: 5 })).toBe('high');
  });
});

describe('the edges of the screen in the app', () => {
  it('lets the app say where they are, with the browser’s own answer behind it', () => {
    expect(withSafeArea('a{top:calc(env(safe-area-inset-top, 0px) + 4px);left:env(safe-area-inset-left)}')).toBe(
      'a{top:calc(var(--safe-top, env(safe-area-inset-top, 0px)) + 4px);left:var(--safe-left, env(safe-area-inset-left, 0px))}',
    );
  });
});

describe('in the app', () => {
  afterEach(() => {
    vi.resetModules();
    delete (globalThis as { BombayApp?: unknown }).BombayApp;
  });
  it('keeps saves with the app, and shows no other way of paying', async () => {
    const kept = new Map<string, string>();
    (globalThis as { BombayApp?: unknown }).BombayApp = {
      facts: () => '{"ramMb":5600,"saver":true}',
      getSave: (k: string) => kept.get(k) ?? null,
      putSave: (k: string, v: string) => void kept.set(k, v),
      removeSave: (k: string) => void kept.delete(k),
    };
    vi.resetModules();
    const { appStorage, phoneFacts } = await import('../src/platform/nativeApp');
    const { SaveStore, defaultSave } = await import('../src/storage/save');
    const { LINKS } = await import('../src/config');
    expect(LINKS.donate).toBe('');
    expect(phoneFacts()).toMatchObject({ ramMb: 5600, saver: true, heat: 0, crashed: false });
    const save = defaultSave();
    save.coins = 77;
    new SaveStore(appStorage).save(save);
    expect(new SaveStore(appStorage).load().coins).toBe(77);
  });
});
