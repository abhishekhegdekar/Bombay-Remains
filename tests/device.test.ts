import { describe, expect, it } from 'vitest';
import { bodiesFor, qualityFor, type DeviceFacts } from '../src/systems/device';
import { defaultSave, parseSave } from '../src/storage/save';

const d = (o: Partial<DeviceFacts>): DeviceFacts => ({ gpu: 'Some GPU', probeMs: 5, memory: 8, cores: 8, touch: false, ...o });

describe('picking the graphics level for a device', () => {
  it('gives strong machines High and weak ones less', () => {
    expect(qualityFor(d({}))).toBe('high');
    expect(qualityFor(d({ probeMs: 25 }))).toBe('medium');
    expect(qualityFor(d({ probeMs: 90 }))).toBe('low');
  });
  it('asks more of a phone before giving it High', () => {
    expect(qualityFor(d({ touch: true, probeMs: 3 }))).toBe('high');
    expect(qualityFor(d({ touch: true, probeMs: 10 }))).toBe('medium');
    expect(qualityFor(d({ touch: true, probeMs: 3, memory: 4 }))).toBe('medium');
    expect(qualityFor(d({ touch: true, probeMs: 3, memory: 2 }))).toBe('low');
    // Browsers that don't tell the memory (Safari, Firefox) are judged on speed alone.
    expect(qualityFor(d({ touch: true, probeMs: 3, memory: undefined }))).toBe('high');
  });
  it('falls back to Low without a graphics chip, or when the test fails', () => {
    expect(qualityFor(d({ gpu: 'ANGLE (Google, Vulkan 1.3 (SwiftShader Device), SwiftShader driver)', probeMs: null }))).toBe('low');
    expect(qualityFor(d({ gpu: 'llvmpipe (LLVM 15)' }))).toBe('low');
    expect(qualityFor(d({ probeMs: null }))).toBe('low');
  });
  it('keeps fewer people ready where memory is short', () => {
    expect(bodiesFor(2, true)).toBeLessThan(bodiesFor(4, true));
    expect(bodiesFor(4, true)).toBeLessThan(bodiesFor(8, false));
  });
  it('lets the game choose on a new save, and leaves an old save’s level alone', () => {
    expect(defaultSave().settings.gfxAuto).toBe(true);
    const old = JSON.parse(JSON.stringify(defaultSave())) as { settings: Record<string, unknown> };
    delete old.settings.gfxAuto;
    delete old.settings.gfxFor;
    old.settings.graphics = 'medium';
    const s = parseSave(JSON.stringify(old)).settings;
    expect(s.gfxAuto).toBe(false);
    expect(s.graphics).toBe('medium');
  });
});
