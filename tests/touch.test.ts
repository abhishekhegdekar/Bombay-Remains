import { describe, expect, it, vi } from 'vitest';
import { Awake } from '../src/core/awake';
import { FootControls, onStickSide } from '../src/core/footControls';
import { Action, Input } from '../src/core/input';

type Fn = (e: unknown) => void;
/** Enough of an element for the controls to listen to and move. */
const node = (): { el: HTMLElement; fire: (type: string, e?: object) => void } => {
  const on = new Map<string, Fn[]>();
  const el = {
    style: {}, classList: { add: () => undefined, remove: () => undefined, toggle: () => undefined },
    addEventListener: (t: string, f: Fn) => void on.set(t, [...(on.get(t) ?? []), f]),
    removeEventListener: () => undefined, setPointerCapture: () => undefined,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }),
  };
  return {
    el: el as unknown as HTMLElement,
    fire: (type, e = {}) => {
      for (const f of on.get(type) ?? []) f({ target: el, pointerId: 1, preventDefault: () => undefined, stopPropagation: () => undefined, ...e });
    },
  };
};
const withWindow = (run: () => void): void => {
  const g = globalThis as { window?: unknown };
  const had = g.window;
  g.window = Object.assign(node().el, { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t) });
  try {
    run();
  } finally {
    g.window = had;
  }
};

describe('Touch controls', () => {
  it('puts the stick on the side away from the buttons', () => {
    expect(onStickSide(100, 0, 800, false)).toBe(true);
    expect(onStickSide(700, 0, 800, false)).toBe(false);
    expect(onStickSide(100, 0, 800, true)).toBe(false);
    expect(onStickSide(700, 0, 800, true)).toBe(true);
  });

  it('brings the stick along with the thumb, so turning back answers at once', () => {
    withWindow(() => {
      const pad = node();
      const c = new FootControls(pad.el, node().el, node().el, node().el);
      pad.fire('pointerdown', { clientX: 200, clientY: 200 });
      pad.fire('pointermove', { clientX: 400, clientY: 200 });
      expect(c.moveX).toBeCloseTo(1);
      // Twenty pixels back from 200 past the start is already less than full; past the middle it is the other way.
      pad.fire('pointermove', { clientX: 380, clientY: 200 });
      expect(c.moveX).toBeLessThan(0.7);
      pad.fire('pointermove', { clientX: 330, clientY: 200 });
      expect(c.moveX).toBeLessThan(0);
      pad.fire('pointerup');
      expect(c.moveX).toBe(0);
    });
  });

  it('ignores the small movements of a thumb at rest', () => {
    withWindow(() => {
      const pad = node();
      const c = new FootControls(pad.el, node().el, node().el, node().el);
      pad.fire('pointerdown', { clientX: 200, clientY: 200 });
      pad.fire('pointermove', { clientX: 203, clientY: 202 });
      expect(Math.hypot(c.moveX, c.moveY)).toBe(0);
    });
  });

  it('lets go of the swing when the touch is taken away by the system', () => {
    withWindow(() => {
      const swing = node();
      const c = new FootControls(node().el, node().el, node().el, swing.el);
      swing.fire('pointerdown');
      expect(c.takeAttack()).toBe(true);
      expect(c.takeAttack()).toBe(true);
      swing.fire('pointercancel');
      expect(c.takeAttack()).toBe(false);
    });
  });

  it('steers a lane at once on an arrow, and again while it is held', () => {
    vi.useFakeTimers();
    withWindow(() => {
      const input = new Input(node().el);
      const left = node();
      input.bindSteer(left.el, Action.Left);
      const got = (): number[] => {
        const out: number[] = [];
        input.drain((a) => out.push(a));
        return out;
      };
      left.fire('pointerdown');
      expect(got()).toEqual([Action.Left]);
      vi.advanceTimersByTime(200);
      expect(got()).toEqual([]);
      vi.advanceTimersByTime(200);
      expect(got()).toEqual([Action.Left]);
      left.fire('pointerup');
      vi.advanceTimersByTime(2000);
      expect(got()).toEqual([]);
      input.destroy();
    });
    vi.useRealTimers();
  });

  it('holds the screen awake while wanted, and asks again after the page was hidden', async () => {
    let held = 0;
    let shown = true;
    const holds: Array<{ released: boolean; release(): Promise<void> }> = [];
    const nav = { wakeLock: { request: () => {
      held++;
      const h = { released: false, release: () => ((h.released = true), Promise.resolve()) };
      holds.push(h);
      return Promise.resolve(h);
    } } };
    const a = new Awake(nav, () => shown);
    a.keep(true);
    await Promise.resolve();
    a.keep(true);
    expect(held).toBe(1);
    holds[0]!.released = true;
    shown = false;
    a.keep(true);
    expect(held).toBe(1);
    shown = true;
    a.keep(true);
    await Promise.resolve();
    expect(held).toBe(2);
    a.keep(false);
    expect(holds[1]!.released).toBe(true);
    expect(() => new Awake(undefined, () => true).keep(true)).not.toThrow();
  });
});
