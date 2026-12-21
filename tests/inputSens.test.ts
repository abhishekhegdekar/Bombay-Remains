import { describe, expect, it } from 'vitest';
import { Action, Input } from '../src/core/input';

/** A canvas-like target that records listeners, so swipes and tilts can be fed by hand. */
function fakeInput(): Input {
  (globalThis as { window?: unknown }).window ??= { addEventListener: () => undefined, removeEventListener: () => undefined };
  const surface = { addEventListener: () => undefined, removeEventListener: () => undefined, getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 }), setPointerCapture: () => undefined } as unknown as HTMLCanvasElement;
  return new Input(surface);
}

describe('steering sensitivity', () => {
  it('needs a smaller lean to change lane when it is higher', () => {
    const low = fakeInput();
    low.sensitivity = 0.5;
    low.onTilt(20);
    const high = fakeInput();
    high.sensitivity = 1.5;
    high.onTilt(12);
    const drain = (i: Input): number[] => {
      const out: number[] = [];
      i.drain((a) => out.push(a));
      return out;
    };
    // 20 degrees is not enough at 0.5 (needs 30); 12 degrees is enough at 1.5 (needs 10).
    expect(drain(low)).toEqual([]);
    expect(drain(high)).toEqual([Action.Right]);
  });
});

describe('swipe steering', () => {
  const press = (i: Input, type: 'onDown' | 'onMove' | 'onUp', x: number, y = 400): void => {
    (i as unknown as Record<string, (e: unknown) => void>)[type]!({ pointerId: 1, clientX: x, clientY: y, preventDefault: () => undefined });
  };
  const drain = (i: Input): number[] => {
    const out: number[] = [];
    i.drain((a) => out.push(a));
    return out;
  };

  it('a short flick changes one lane', () => {
    const i = fakeInput();
    press(i, 'onDown', 200);
    press(i, 'onMove', 230);
    press(i, 'onMove', 250);
    press(i, 'onUp', 250);
    expect(drain(i)).toEqual([Action.Right]);
  });

  it('a long drag the same way crosses two lanes, and no more', () => {
    const i = fakeInput();
    press(i, 'onDown', 300);
    press(i, 'onMove', 270);
    press(i, 'onMove', 225);
    press(i, 'onMove', 150);
    press(i, 'onMove', 40);
    press(i, 'onUp', 40);
    expect(drain(i)).toEqual([Action.Left, Action.Left]);
  });

  it('a quick tap still steers by screen half', () => {
    const i = fakeInput();
    press(i, 'onDown', 50);
    press(i, 'onUp', 50);
    expect(drain(i)).toEqual([Action.Left]);
  });
});
