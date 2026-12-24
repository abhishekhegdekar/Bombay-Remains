import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { FootControls as Controls } from '../src/core/footControls';
import { Gamepad, GLYPHS, type PadButton, type PadLike } from '../src/core/gamepad';
import { cardFor, CONTROLS, howTo, PLACE_CONTROLS, type Device } from '../src/data/controls';

const DEVICES: readonly Device[] = ['keys', 'xbox', 'playstation', 'touch'];
const every = [...CONTROLS.flatMap((g) => g.list), ...Object.values(PLACE_CONTROLS).flat()];

const pad = (o: { id?: string; mapping?: string; down?: readonly number[]; axes?: number[] } = {}): PadLike => ({
  id: o.id ?? 'Xbox Wireless Controller', mapping: o.mapping ?? 'standard',
  buttons: Array.from({ length: 18 }, (_, i) => ({ pressed: !!o.down?.includes(i), value: o.down?.includes(i) ? 1 : 0 })),
  axes: o.axes ?? [0, 0, 0, 0],
});

describe('what the controls pages say', () => {
  it('has something to say for every device, and names only buttons a controller has', () => {
    for (const d of DEVICES) for (const g of CONTROLS) expect(g.list.filter((c) => howTo(c, d)).length, `${g.id} on ${d}`).toBeGreaterThan(3);
    const known = new Set([...Object.keys(GLYPHS.xbox), 'lstick', 'rstick']);
    for (const c of every) for (const [, b] of (c.pad ?? '').matchAll(/\{([a-z]+)\}/g)) expect(known.has(b!), `${c.does}: ${b}`).toBe(true);
  });

  it('gives no controller button on foot two things to do', () => {
    const used = new Map<string, string>();
    for (const c of CONTROLS.find((g) => g.id === 'foot')!.list) {
      // (Both sticks together, for Little Wolf, is a press of its own.)
      for (const way of (c.pad ?? '').split(' or ')) {
        if (way.includes('together')) continue;
        for (const [, b] of way.matchAll(/\{([a-z]+)\}/g)) {
          expect(used.has(b!) && used.get(b!) !== c.does, `${b}: ${used.get(b!)} and ${c.does}`).toBe(false);
          used.set(b!, c.does);
        }
      }
    }
  });

  it('shows on the card before a walk only what Raj can do by then', () => {
    const foot = CONTROLS.find((g) => g.id === 'foot')!.list;
    const names = (has: Parameters<typeof cardFor>[1]): string[] => cardFor(foot, has).map((c) => c.does);
    const bare = names({ pistol: false, dog: false });
    expect(bare).toContain('Sneak');
    expect(bare).toContain('Move the camera');
    for (const n of ['Fire', 'Reload', 'Send Sheru', 'Little Wolf']) expect(bare).not.toContain(n);
    expect(names({ pistol: true, dog: true })).toEqual(expect.arrayContaining(['Fire', 'Send Sheru']));
    expect(names({ pistol: true, dog: true })).not.toContain('Little Wolf');
    expect(names({ pistol: true, dog: true, wolf: true })).toContain('Little Wolf');
  });
});

describe('a controller on foot', () => {
  let FootControls: typeof Controls;
  const part = (): HTMLElement => ({ addEventListener: () => undefined, style: {}, classList: { add: () => undefined, remove: () => undefined } }) as unknown as HTMLElement;
  beforeAll(async () => {
    vi.stubGlobal('window', { addEventListener: () => undefined });
    ({ FootControls } = await import('../src/core/footControls'));
  });
  const make = (): Controls => {
    const c = new FootControls(part(), part(), part(), part());
    c.enabled = true;
    return c;
  };
  const AT: Record<string, number> = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, ls: 10, rs: 11, up: 12, left: 14, right: 15 } satisfies Partial<Record<PadButton, number>>;
  /** One frame after another with these buttons down. */
  const play = (c: Controls, armed: boolean, ...frames: string[][]): void => {
    const g = new Gamepad();
    for (const f of frames) c.padStep(g.read(pad({ down: f.map((b) => AT[b]!) })), armed);
  };

  it('goes low on B and up on the next; the left trigger keeps him low while it is held', () => {
    const c = make();
    play(c, false, ['b'], ['b'], []);
    expect(c.low).toBe(true);
    play(c, false, ['b'], []);
    expect(c.low).toBe(false);
    const g = new Gamepad();
    c.padStep(g.read(pad({ down: [6] })), false);
    expect(c.low).toBe(true);
    c.padStep(g.read(pad()), false);
    expect(c.low).toBe(false);
  });

  it('fires with the right trigger once he has the pistol, and swings with it before that', () => {
    const c = make();
    play(c, false, ['rt'], []);
    expect(c.takeFire()).toBe(false);
    expect(c.takeAttack()).toBe(true);
    play(c, true, ['rt'], []);
    expect(c.takeFire()).toBe(true);
    expect(c.takeAttack()).toBe(false);
  });

  it('lets Little Wolf out on both sticks together, whichever goes down first, and never on one', () => {
    const c = make();
    play(c, false, ['ls'], [], ['rs'], []);
    expect(c.takeWolf()).toBe(false);
    play(c, false, ['ls'], ['ls', 'rs'], ['ls', 'rs']);
    expect(c.takeWolf()).toBe(true);
    expect(c.takeWolf()).toBe(false);
    play(c, false, ['rs'], ['ls', 'rs']);
    expect(c.takeWolf()).toBe(true);
    play(c, false, ['right']);
    expect(c.takeWolf()).toBe(true);
  });

  it('forgets everything it held on a reset', () => {
    const c = make();
    play(c, true, ['lt', 'x', 'y', 'lb', 'right']);
    c.reset();
    expect([c.low, c.takeAttack(), c.takeThrow(), c.takeWolf(), c.takeDog()]).toEqual([false, false, false, false, null]);
  });
});

describe('a PlayStation controller the browser hands over raw', () => {
  const id = '054c-0ce6-DualSense Wireless Controller';
  const held = (down: number[], axes: number[] = []): PadButton[] => {
    const a = [0, 0, 0, -1, -1, 0, 0, 0, 0, 3.28];
    axes.forEach((v, i) => (a[i] = v));
    return [...new Gamepad().read(pad({ id, mapping: '', down, axes: a })).held];
  };
  it('reads cross, circle, square and triangle where that pad has them', () => {
    expect(held([1])).toEqual(['a']);
    expect(held([2])).toEqual(['b']);
    expect(held([0])).toEqual(['x']);
    expect(held([3])).toEqual(['y']);
  });
});
