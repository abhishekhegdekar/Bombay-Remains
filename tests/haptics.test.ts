import { describe, expect, it } from 'vitest';
import { FEELINGS, Haptics, PIECE_FEELINGS, phoneMotor, phonePattern, type Pulse } from '../src/core/haptics';
import { nextIn, wrapIn, type Box } from '../src/ui/nav';

const rig = (pad: boolean): { h: Haptics; pulses: Pulse[]; buzz: number[][] } => {
  const pulses: Pulse[] = [];
  const buzz: number[][] = [];
  const h = new Haptics({ padReady: () => pad, rumble: (p) => (pulses.push(p), true), vibrate: (v) => (buzz.push(v), true) });
  h.step(1000);
  return { h, pulses, buzz };
};

describe('Haptics', () => {
  it('uses the controller while one is in use, and the phone otherwise, never both', () => {
    const a = rig(true);
    a.h.play('hit');
    expect(a.pulses).toHaveLength(1);
    expect(a.buzz).toHaveLength(0);
    const b = rig(false);
    b.h.play('hit');
    expect(b.pulses).toHaveLength(0);
    expect(b.buzz).toEqual([[55]]);
  });

  it('plays the later pulses of a crash when they are due', () => {
    const { h, pulses } = rig(true);
    h.play('crash');
    expect(pulses).toHaveLength(1);
    h.step(1360);
    expect(pulses).toHaveLength(2);
    h.step(1600);
    expect(pulses).toHaveLength(3);
  });

  it('never lets a small bump cut a crash short, and lets a crash cut a bump short', () => {
    const { h, pulses } = rig(true);
    h.play('crash');
    h.play('bump');
    expect(pulses).toHaveLength(1);
    h.step(3000);
    h.play('bump');
    h.play('crash');
    expect(pulses[pulses.length - 1]!.strong).toBe(1);
    // The bump's second pulse went with it.
    h.step(3110);
    expect(pulses).toHaveLength(3);
  });

  it('is silent when off, half as strong when light, and keeps ticks off a phone set to light', () => {
    const p = rig(true);
    p.h.pad = 'off';
    p.h.play('crash');
    expect(p.pulses).toHaveLength(0);
    p.h.pad = 'light';
    p.h.play('crash');
    expect(p.pulses[0]!.strong).toBe(0.5);
    const f = rig(false);
    f.h.phone = 'light';
    f.h.play('lane');
    expect(f.buzz).toHaveLength(0);
    f.h.play('crash');
    expect(f.buzz[0]).toEqual([75, 50, 30, 50, 15]);
    f.h.phone = 'off';
    f.h.step(9000);
    f.h.play('crash');
    expect(f.buzz).toHaveLength(1);
  });

  it('hums only on a controller, and gives way to anything else', () => {
    const { h, pulses, buzz } = rig(true);
    h.hum(0, 0, 0, 0);
    expect(pulses).toHaveLength(0);
    h.hum(0, 0, 0.3, 0);
    h.hum(0, 0, 0.3, 0);
    expect(pulses).toHaveLength(1);
    h.play('hit');
    h.step(1115);
    h.hum(0, 0, 0.3, 0);
    expect(pulses).toHaveLength(2);
    const f = rig(false);
    f.h.hum(1, 1, 1, 1);
    expect(f.buzz.concat(buzz)).toHaveLength(0);
  });

  it('stops everything at once when the game is paused', () => {
    const { h, pulses } = rig(true);
    h.play('crash');
    h.stop();
    expect(pulses[pulses.length - 1]).toMatchObject({ strong: 0, weak: 0 });
    h.step(1400);
    expect(pulses).toHaveLength(2);
  });

  it('keeps every feeling within what the motors take, short enough to feel like the moment it belongs to', () => {
    for (const f of Object.values(FEELINGS)) {
      for (const p of f.pad) {
        for (const v of [p.strong, p.weak, ('rt' in p && p.rt) || 0]) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(1);
        expect(('at' in p ? p.at : 0) + p.ms).toBeLessThan(3300);
      }
      expect(phonePattern(f.phone, 'strong').reduce((a, b) => a + b, 0)).toBeLessThan(1800);
    }
    for (const k of Object.values(PIECE_FEELINGS)) expect(FEELINGS[k!]).toBeDefined();
  });

  it('knows what each kind of device can do', () => {
    const vibrate = (): boolean => true;
    expect(phoneMotor({ vibrate, userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 10 Pro) Chrome/143 Mobile' })).toBe('full');
    expect(phoneMotor({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) Safari' })).toBe('tick');
    expect(phoneMotor({ vibrate, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64) Chrome/143' })).toBe('none');
    expect(phoneMotor({ userAgent: 'Mozilla/5.0 (Android 16; Mobile; rv:146.0) Firefox/146.0' })).toBe('none');
    expect(phoneMotor(undefined)).toBe('none');
  });
});

describe('Menu focus', () => {
  const box = (left: number, top: number, w: number, h = 30): Box => ({ left, top, right: left + w, bottom: top + h });
  // A settings page: a row of three, a slider, a row of two, a wide button.
  const page = [box(200, 0, 50), box(254, 0, 50), box(308, 0, 50), box(180, 50, 178), box(254, 100, 50), box(308, 100, 50), box(0, 160, 358)];

  it('goes down row by row and stays near where it was', () => {
    expect(nextIn(page[1]!, page, 0, 1)).toBe(3);
    expect(nextIn(page[3]!, page, 0, 1)).toBe(4);
    expect(nextIn(page[5]!, page, 0, 1)).toBe(6);
    expect(nextIn(page[6]!, page, 0, 1)).toBe(-1);
    // From the last one back to the top, and from the top to the last.
    expect(wrapIn(page[6]!, page, 1)).toBe(0);
    expect(wrapIn(page[1]!, page, -1)).toBe(6);
    expect(nextIn(page[4]!, page, 0, -1)).toBe(3);
  });

  it('goes left and right only within a row', () => {
    expect(nextIn(page[0]!, page, 1, 0)).toBe(1);
    expect(nextIn(page[2]!, page, 1, 0)).toBe(-1);
    expect(nextIn(page[5]!, page, -1, 0)).toBe(4);
    expect(nextIn(page[6]!, page, 1, 0)).toBe(-1);
  });
});
