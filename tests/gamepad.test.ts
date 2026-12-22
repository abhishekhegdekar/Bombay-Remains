import { describe, expect, it } from 'vitest';
import { GLYPHS, Gamepad, deadZone, padFamily, padThrottle, type PadLike } from '../src/core/gamepad';
import { Input } from '../src/core/input';

const fake = (o: { id?: string; buttons?: Record<number, number>; axes?: number[]; rumble?: Array<unknown> } = {}): PadLike => ({
  id: o.id ?? 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (o.buttons?.[i] ?? 0) > 0.5, value: o.buttons?.[i] ?? 0 })),
  axes: o.axes ?? [0, 0, 0, 0],
  vibrationActuator: o.rumble ? { playEffect: (type, params) => { o.rumble!.push([type, params]); return Promise.resolve('complete'); } } : null,
});

describe('Controller', () => {
  it('tells PlayStation pads from Xbox-style ones and names the buttons to match', () => {
    expect(padFamily('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('playstation');
    expect(padFamily('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)')).toBe('playstation');
    expect(padFamily('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
    expect(padFamily('8BitDo Pro 2')).toBe('xbox');
    expect(padFamily('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)')).toBe('xbox');
    expect(GLYPHS.playstation.a).toBe('✕');
    expect(GLYPHS.xbox.rt).toBe('RT');
  });

  it('reads analog triggers as a throttle from full brake to full gas', () => {
    const g = new Gamepad();
    expect(padThrottle(g.read(fake({ buttons: { 7: 0.5 } })))).toBeCloseTo(0.5);
    expect(padThrottle(g.read(fake({ buttons: { 7: 1, 6: 0.4 } })))).toBeCloseTo(-0.4);
    expect(padThrottle(g.read(fake({ buttons: { 0: 1 } })))).toBe(1);
    expect(padThrottle(g.read(fake()))).toBe(0);
  });

  it('applies the dead zone from Settings to the stick', () => {
    const g = new Gamepad();
    expect(g.read(fake({ axes: [0.2, 0] })).x).toBe(0);
    g.dead = 0.1;
    expect(g.read(fake({ axes: [0.2, 0] })).x).toBeGreaterThan(0);
    expect(deadZone(1, 0.3)).toBe(1);
  });

  it('fires a button once per press, and a stick flick once per push', () => {
    const g = new Gamepad();
    expect(g.read(fake({ buttons: { 0: 1 } })).pressed.has('a')).toBe(true);
    expect(g.read(fake({ buttons: { 0: 1 } })).pressed.has('a')).toBe(false);
    g.read(fake({ axes: [-0.9, 0] }));
    expect(g.flick).toBe(-1);
    g.read(fake({ axes: [-0.9, 0] }));
    expect(g.flick).toBe(0);
  });

  it('rumbles only pads that can', () => {
    const g = new Gamepad();
    const log: unknown[] = [];
    g.read(fake({ rumble: log }));
    expect(g.rumble(200, 1, 0.5)).toBe(true);
    expect(log[0]).toEqual(['dual-rumble', { duration: 200, strongMagnitude: 1, weakMagnitude: 0.5 }]);
    expect(g.motors).toBe('grips');
    g.read(fake());
    expect(g.rumble(200, 1, 0.5)).toBe(false);
    expect(g.motors).toBe('none');
  });

  it('drives the motors in the triggers where the controller has them', () => {
    const g = new Gamepad();
    const log: unknown[] = [];
    const xbox = fake({ rumble: log });
    g.read({ ...xbox, vibrationActuator: { ...xbox.vibrationActuator, effects: ['dual-rumble', 'trigger-rumble'] } });
    expect(g.motors).toBe('triggers');
    expect(g.rumble(90, 0.7, 0.9, 0, 2)).toBe(true);
    expect(log[0]).toEqual(['trigger-rumble', { duration: 90, strongMagnitude: 0.7, weakMagnitude: 0.9, leftTrigger: 0, rightTrigger: 1 }]);
  });

  it('lets a half-pressed trigger drive at part throttle, and keys still win at full', () => {
    const surface = { addEventListener: () => undefined, removeEventListener: () => undefined, getBoundingClientRect: () => ({ left: 0, width: 100 }) } as unknown as HTMLElement;
    const g = globalThis as unknown as { window?: unknown };
    const had = 'window' in g;
    if (!had) g.window = surface;
    const inp = new Input(surface);
    inp.padThrottle = 0.4;
    expect(inp.throttle).toBeCloseTo(0.4);
    inp.padThrottle = -0.7;
    expect(inp.throttle).toBeCloseTo(-0.7);
    inp.destroy();
    if (!had) delete g.window;
  });
});

describe('Controller in a page without the gamepad permission', () => {
  it('plays on with no pad when getGamepads is blocked, and stops asking', () => {
    const nav = globalThis.navigator as unknown as { getGamepads?: () => unknown };
    const had = Object.getOwnPropertyDescriptor(nav, 'getGamepads');
    let calls = 0;
    Object.defineProperty(nav, 'getGamepads', {
      configurable: true,
      value: () => {
        calls++;
        throw new DOMException('Access to the feature "gamepad" is disallowed by permissions policy.', 'SecurityError');
      },
    });
    try {
      const g = new Gamepad();
      expect(g.poll().connected).toBe(false);
      expect(g.poll().connected).toBe(false);
      expect(calls).toBe(1);
    } finally {
      if (had) Object.defineProperty(nav, 'getGamepads', had);
      else delete nav.getGamepads;
    }
  });
});
