import { describe, expect, it } from 'vitest';
import { DynamicResolution, FramePacer, RES } from '../src/systems/frameRate';
import { PerfWatch } from '../src/systems/perf';

/** Counts drawn frames over `seconds` of a screen refreshing at `hz`, with a little jitter. */
function drawn(hz: number, cap: 60 | 30, seconds = 10): number {
  const p = new FramePacer();
  let n = 0;
  const tick = 1000 / hz;
  for (let i = 0; i < hz * seconds; i++) {
    const jitter = ((i * 7919) % 11) / 10 - 0.5; // ±0.5 ms
    if (p.due(1000 + i * tick + jitter, cap)) n++;
  }
  return n / seconds;
}

describe('frame pacer', () => {
  it('draws every frame on a 60 Hz screen at the 60 cap', () => {
    expect(drawn(60, 60)).toBeGreaterThanOrEqual(59);
  });
  it('holds 60 on 90, 120 and 144 Hz screens', () => {
    for (const hz of [90, 120, 144]) {
      const fps = drawn(hz, 60);
      expect(fps).toBeGreaterThan(57);
      expect(fps).toBeLessThan(63);
    }
  });
  it('draws every other frame at the 30 cap', () => {
    for (const hz of [60, 120]) {
      const fps = drawn(hz, 30);
      expect(fps).toBeGreaterThan(29);
      expect(fps).toBeLessThan(31);
    }
  });
  it('picks up again straight after a stall', () => {
    const p = new FramePacer();
    expect(p.due(0, 60)).toBe(true);
    expect(p.due(16.7, 60)).toBe(true);
    // The tab was hidden for 5 s.
    expect(p.due(5000, 60)).toBe(true);
    expect(p.due(5016.7, 60)).toBe(true);
  });
});

describe('dynamic resolution', () => {
  const run = (d: DynamicResolution, dt: number, seconds: number, target = 1 / 60): void => {
    for (let t = 0; t < seconds; t += dt) {
      const s = d.feed(dt, target, true);
      if (s !== null) {
        expect(s).toBeGreaterThanOrEqual(RES.min);
        expect(s).toBeLessThanOrEqual(1);
      }
    }
  };
  it('stays at full resolution while frames are on time', () => {
    const d = new DynamicResolution();
    run(d, 1 / 60, 30);
    expect(d.scale).toBe(1);
  });
  it('steps down when frames run long, and stops at the floor', () => {
    const d = new DynamicResolution();
    run(d, 1 / 40, 3);
    expect(d.scale).toBeLessThan(1);
    run(d, 1 / 25, 30);
    expect(d.atFloor).toBe(true);
  });
  it('comes back up once frames recover', () => {
    const d = new DynamicResolution();
    run(d, 1 / 40, 3);
    const low = d.scale;
    run(d, 1 / 60, 40);
    expect(d.scale).toBeGreaterThan(low);
  });
  it('judges a 30 fps cap against 33 ms, not 16 ms', () => {
    const d = new DynamicResolution();
    run(d, 1 / 30, 30, 1 / 30);
    expect(d.scale).toBe(1);
  });
  it('does not bounce: a step up that slows frames becomes a ceiling', () => {
    const d = new DynamicResolution();
    // The device manages 60 at 0.8 but not above.
    const dtAt = (s: number): number => (s > 0.81 ? 1 / 45 : 1 / 60);
    let changes = 0;
    let above = 0;
    let frames = 0;
    for (let t = 0; t < 60; t += 1 / 60) {
      if (d.feed(dtAt(d.scale), 1 / 60, true) !== null) changes++;
      if (d.scale > 0.81) above++;
      frames++;
    }
    // Only a brief retry now and then above the level that works.
    expect(above / frames).toBeLessThan(0.15);
    expect(changes).toBeLessThan(10);
  });
});

describe('perf watch with a frame cap', () => {
  it('does not mistake a steady 30 fps cap for a slow device', () => {
    const w = new PerfWatch();
    let fired = false;
    for (let t = 0; t < 30; t += 1 / 30) fired = w.feed(1 / 30, true, 1 / 30) || fired;
    expect(fired).toBe(false);
  });
  it('still drops to Low when 30 fps play is clearly too slow', () => {
    const w = new PerfWatch();
    let fired = false;
    for (let t = 0; t < 30; t += 1 / 18) fired = w.feed(1 / 18, true, 1 / 30) || fired;
    expect(fired).toBe(true);
  });
});
