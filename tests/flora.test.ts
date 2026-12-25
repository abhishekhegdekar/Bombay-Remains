import { describe, expect, it } from 'vitest';
import { GeoBuilder, noShape } from '../src/render3d/geo';
import { banyan, BLADE_SWAY, canopyTree, conePine, palm, shrub, sward, verge } from '../src/render3d/flora';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/storage/save';

const tris = (fn: (b: GeoBuilder) => void): { n: number; swayed: number } => {
  const b = new GeoBuilder();
  fn(b);
  const g = b.build();
  const sway = g.getAttribute('sway');
  let swayed = 0;
  for (let i = 0; i < sway.count; i++) if (sway.getX(i) > 0) swayed++;
  return { n: g.getAttribute('position').count / 3, swayed };
};

/** Triangles left once it is seen from down the road. */
const far = (fn: (b: GeoBuilder) => void): number => {
  const b = new GeoBuilder();
  fn(b);
  const [from, to] = (b.build(true).userData.tiers as { far: [number, number] }).far;
  return (to - from) / 3;
};

describe('Flora', () => {
  it('keeps each plant cheap: a palm, a shade tree and a shrub stay within their triangle budgets', () => {
    expect(tris((b) => palm(b, new Rng(1), 0, 0, 0.2)).n).toBeLessThanOrEqual(760);
    expect(tris((b) => canopyTree(b, new Rng(2), ['#3f7d3a'], '#6b4a2f', 0, 0, 1, 1, 1)).n).toBeLessThanOrEqual(1700);
    // Further off only the clumps and the trunk are drawn: fewer than half.
    expect(far((b) => canopyTree(b, new Rng(2), ['#3f7d3a'], '#6b4a2f', 0, 0, 1, 1, 1))).toBeLessThanOrEqual(820);
    expect(tris((b) => conePine(b, new Rng(2), 0, 0, 0, 2)).n).toBeLessThanOrEqual(150);
    expect(tris((b) => banyan(b, new Rng(2), 0, 0)).n).toBeLessThanOrEqual(3000);
    expect(tris((b) => shrub(b, new Rng(3), 0, 0)).n).toBeLessThanOrEqual(420);
    expect(tris((b) => verge(b, new Rng(4), 0, 5, 0, -40, 34)).n).toBeLessThanOrEqual(34 * 50);
  });

  it('marks leaves with sway, so they move in the wind and take the leaf glow', () => {
    const p = tris((b) => palm(b, new Rng(5), 0, 0, 0.1));
    expect(p.swayed).toBeGreaterThan(p.n);
    const t = tris((b) => canopyTree(b, new Rng(6), ['#3f7d3a'], '#6b4a2f', 0, 0, 1));
    expect(t.swayed).toBeGreaterThan(0);
  });

  it('puts night flowers on the glow layer only when asked', () => {
    const b = new GeoBuilder();
    const glow = new GeoBuilder();
    verge(b, new Rng(7), 0, 5, 0, -40, 60, false, glow);
    shrub(b, new Rng(8), 0, 0, 1, glow);
    expect(glow.build().getAttribute('position').count).toBeGreaterThan(0);
  });
});

describe('Graphics presets', () => {
  it('keeps Medium as its own preset when loading a save, and falls back to High for junk', () => {
    const mk = (g: unknown): string => { const s = JSON.parse(JSON.stringify(parseSave(null))); s.settings.graphics = g; return JSON.stringify(s); };
    expect(parseSave(mk('medium')).settings.graphics).toBe('medium');
    expect(parseSave(mk('low')).settings.graphics).toBe('low');
    expect(parseSave(mk('ultra')).settings.graphics).toBe('high');
  });

  it('stands long grass only where it is let, rooted in the ground, with tips the shader knows as blades', () => {
    const b = new GeoBuilder();
    sward(b, new Rng(4), -6, 6, -20, 0, 900, '#6f8a48', (x) => x < 0);
    const g = b.build();
    const [pos, sway] = [g.getAttribute('position'), g.getAttribute('sway')];
    expect(pos.count / 3).toBeGreaterThan(200);
    expect(pos.count / 3).toBeLessThanOrEqual(900);
    for (let i = 0; i < pos.count; i++) {
      // (A blade leans up to a third of a metre out of its clump.)
      expect(pos.getX(i)).toBeLessThan(0.6);
      expect(sway.getX(i) === 0 ? pos.getY(i) === 0 : Math.abs(sway.getX(i) - BLADE_SWAY) < 1e-6 && pos.getY(i) > 0).toBe(true);
    }
    expect(BLADE_SWAY).toBeGreaterThan(1.4);
    expect(BLADE_SWAY).toBeLessThan(2);
  });

  it('keeps a shape that is not there yet like the real ones to the shader compiler', () => {
    const b = new GeoBuilder();
    b.box(1, 1, 1, 0, 0, 0, '#ffffff');
    const [real, none] = [b.build(), noShape()];
    for (const k of ['position', 'normal', 'color']) {
      expect(none.getAttribute(k).itemSize).toBe(real.getAttribute(k).itemSize);
      expect(none.getAttribute(k).count).toBe(0);
    }
  });
});
