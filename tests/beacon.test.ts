import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Beacon, BEACON_AHEAD } from '../src/render3d/beacon';
import { routeMapSvg } from '../src/ui/routeMap';

describe('Camp beacon', () => {
  it('draws nothing until switched on, and nothing again once switched off', () => {
    const b = new Beacon(new THREE.Scene());
    b.update(0.1, 0, 5000, 18);
    expect(b.group.visible).toBe(false);
    b.set(true, true);
    b.update(0.1, 0, 5000, 18);
    expect(b.group.visible).toBe(true);
    b.set(false, true);
    expect(b.group.visible).toBe(false);
    expect(b.active).toBe(false);
  });

  it('keeps the mast ahead of the player, then lets the camp come closer for real', () => {
    const b = new Beacon(new THREE.Scene());
    b.set(true, true);
    const beam = b.group.children[0]!;
    b.update(0.1, -500, 8000, 18);
    expect(beam.position.z).toBeCloseTo(-500 - BEACON_AHEAD);
    b.update(0.1, -500, 60, 18);
    expect(beam.position.z).toBeCloseTo(-560);
  });

  it('sweeps: the beam faces the SUV once per turn, and the rest of the time looks away', () => {
    const b = new Beacon(new THREE.Scene());
    b.set(true, true);
    let peak = 0;
    let low = 1;
    for (let i = 0; i < 8 * 30; i++) {
      b.update(1 / 30, 0, 5000, 18);
      peak = Math.max(peak, b.facing);
      low = Math.min(low, b.facing);
    }
    expect(peak).toBeGreaterThan(0.95);
    expect(low).toBeLessThan(0.05);
  });

  it('pulses rings at the camp on the chosen route only', () => {
    expect(routeMapSvg('coast', 3)).toContain('beacon-ring');
    expect(routeMapSvg(null, 0)).not.toContain('beacon-ring');
  });
});
