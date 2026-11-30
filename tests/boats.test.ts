import { describe, expect, it } from 'vitest';
import { boatGeometry, konkanLook, type BoatLook } from '../src/render3d/boats';
import { Rng } from '../src/core/rng';

const swayRange = (look: BoatLook): [number, number, number] => {
  const g = boatGeometry(new Rng(3), look);
  const s = g.getAttribute('sway');
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < s.count; i++) {
    lo = Math.min(lo, s.getX(i));
    hi = Math.max(hi, s.getX(i));
  }
  return [lo, hi, g.getAttribute('position').count / 3];
};

describe('Boats', () => {
  it('marks a boat afloat with negative sway (it bobs) and one on the sand with none', () => {
    const [lo, hi] = swayRange({ kind: 'trawler', paint: '#2e6fb7', trim: '#f4f2ee', len: 8, afloat: true });
    expect(lo).toBe(-1);
    expect(hi).toBe(0);
    const [lo2, hi2] = swayRange({ kind: 'trawler', paint: '#2e6fb7', trim: '#f4f2ee', len: 8, afloat: false });
    expect(lo2).toBe(0);
    expect(hi2).toBe(0);
  });

  it('keeps each kind of boat cheap', () => {
    expect(swayRange({ kind: 'trawler', paint: '#d8432f', trim: '#f4f2ee', len: 9, afloat: true })[2]).toBeLessThanOrEqual(1400);
    expect(swayRange({ kind: 'canoe', paint: '#d8432f', trim: '#f4f2ee', len: 6, afloat: true })[2]).toBeLessThanOrEqual(700);
    expect(swayRange({ kind: 'navy', paint: '#8a9096', trim: '#6a7076', len: 20, afloat: true })[2]).toBeLessThanOrEqual(1400);
  });

  it('picks fishing boat paint and trim that differ', () => {
    const rng = new Rng(11);
    for (let i = 0; i < 50; i++) {
      const l = konkanLook(rng);
      expect(l.paint).not.toBe(l.trim);
      expect(['trawler', 'canoe']).toContain(l.kind);
    }
  });
});
