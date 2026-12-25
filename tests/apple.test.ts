import { describe, expect, it } from 'vitest';
import { limitsFor, type PhoneFacts } from '../src/platform/nativeApp';
import { appleLevel, applePower, dotsFor } from '../src/systems/apple';

const facts = (o: Partial<PhoneFacts>): PhoneFacts => ({ os: 'mac', version: '5.3.0', api: 26, ramMb: 8192, lowRam: false, mediaClass: 0, crashed: false, chip: 'Apple M3', gpuCores: 8, gpuFamily: 9, saver: false, heat: 0, mode: 'standard', ...o });

describe("Apple's chips", () => {
  it('counts a chip by its cores and their generation', () => {
    const m1 = applePower(facts({ chip: 'Apple M1', gpuCores: 8, gpuFamily: 7 }));
    const m3 = applePower(facts({}));
    const m3max = applePower(facts({ chip: 'Apple M3 Max', gpuCores: 40 }));
    const a15 = applePower(facts({ os: 'ios', chip: 'Apple A15 GPU', gpuCores: 0, gpuFamily: 8 }));
    expect(a15).toBeLessThan(m1);
    expect(m1).toBeLessThan(m3);
    expect(m3).toBeLessThan(m3max);
  });
  it('starts every M chip on High at least, the big ones on Ultra, and spares small or old phones', () => {
    expect(appleLevel(facts({}))).toEqual({ graphics: 'high', ultra: false });
    expect(appleLevel(facts({ chip: 'Apple M3 Pro', gpuCores: 18 }))).toEqual({ graphics: 'high', ultra: true });
    expect(appleLevel(facts({ os: 'ios', chip: 'Apple M2 GPU', gpuCores: 0, gpuFamily: 8 }))).toEqual({ graphics: 'high', ultra: false });
    expect(appleLevel(facts({ os: 'ios', chip: 'Apple A12 GPU', gpuCores: 0, gpuFamily: 5, ramMb: 2800 })).graphics).toBe('medium');
  });
  it('gives Ultra fewer dots than High, and Low as many as it likes', () => {
    expect(dotsFor(10, 'high', true)).toBeLessThan(dotsFor(10, 'high', false));
    expect(dotsFor(10, 'low', false)).toBe(Infinity);
  });
});

describe('minding a Mac, an iPhone or an iPad', () => {
  const state = (o: object) => ({ saver: false, heat: 0, mode: 'standard' as const, ...o });
  it('keeps 60 on a warm Mac and draws less sharply instead', () => {
    expect(limitsFor(state({ heat: 1 }), 'mac')).toEqual({ fps: 60, scale: 1, why: '' });
    expect(limitsFor(state({ heat: 3 }), 'mac').fps).toBe(60);
    expect(limitsFor(state({ heat: 3 }), 'mac').scale).toBeLessThan(1);
    expect(limitsFor(state({ heat: 4 }), 'mac').fps).toBe(30);
  });
  it('speaks of Low Power Mode, not of Battery Saver', () => {
    expect(limitsFor(state({ saver: true }), 'ios').why).toMatch(/Low Power Mode/);
  });
});
