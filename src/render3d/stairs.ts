import * as THREE from 'three';
import { GeoBuilder } from './geo';
import { Surf } from './surfaces';

/**
 * Real stairs in a level that is played on the flat. The rules know only a floor plan; here the
 * floor, and all that stands on it, goes down by one drop over each flight. What is built once is
 * lowered as it is built; what moves is lowered as it is drawn.
 */
export class Stairs {
  /** `flights`: where each one runs, in metres along the level. */
  constructor(readonly flights: ReadonlyArray<readonly [number, number]>, readonly drop: number) {}

  /** How far down the floor is, `d` metres along the level. */
  down(d: number): number {
    let y = 0;
    for (const [a, b] of this.flights) y += this.drop * Math.min(1, Math.max(0, (d - a) / (b - a)));
    return y;
  }

  /** The stretch from `d0` to `d1` cut where the slope changes, so that long walls and lids follow it. */
  pieces(d0: number, d1: number): Array<[number, number]> {
    const cuts = [d0, ...this.flights.flat().filter((d) => d > d0 && d < d1), d1];
    return cuts.slice(1).map((d, i) => [cuts[i]!, d]);
  }

  /** The landings between `d0` and `d1`: the pieces that are not stairs. */
  landings(d0: number, d1: number): Array<[number, number]> {
    return this.pieces(d0, d1).filter(([a, b]) => !this.on((a + b) / 2));
  }

  on(d: number): boolean {
    return this.flights.some(([a, b]) => d > a && d < b);
  }

  /** Lowers geometry built on the flat, in scene space (the level runs along -z). */
  lower<G extends THREE.BufferGeometry>(g: G, k = 1): G {
    const p = g.getAttribute('position');
    if (!p) return g;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - k * this.down(-p.getZ(i)));
    g.computeBoundingSphere();
    return g;
  }

  /** Adds things made at their true height to a builder whose geometry will be lowered. */
  level(to: GeoBuilder, build: (b: GeoBuilder) => void): void {
    const b = new GeoBuilder();
    build(b);
    const g = this.lower(b.build(), -1);
    to.addBuilt(g, new THREE.Matrix4());
    g.dispose();
  }

  /** A flight between walls: worn terrazzo treads with a dark nosing, handrails both sides. */
  flight(to: GeoBuilder, i: number, x: number, hw: number): void {
    const [a, b1] = this.flights[i]!;
    const n = Math.round(this.drop / 0.175);
    const rise = this.drop / n;
    const run = (b1 - a) / n;
    const y0 = -this.down(a);
    this.level(to, (b) => {
      for (let s = 0; s < n; s++) {
        const top = y0 - (s + 0.5) * rise;
        const z = -(a + (s + 0.5) * run);
        b.surface = Surf.Concrete;
        b.box(hw * 2, rise + 0.06, run + 0.03, x, top - (rise + 0.06) / 2, z - 0.015, s % 2 ? '#9a9486' : '#928c7e');
        b.surface = Surf.None;
        b.box(hw * 2, 0.014, 0.05, x, top + 0.003, z - run / 2 + 0.03, '#4f4a44');
        // The middle of each tread is worn pale.
        b.box(hw * 0.9, 0.004, run * 0.7, x + ((s * 7) % 5) * 0.05 - 0.1, top + 0.002, z + 0.02, '#a8a294');
      }
    });
    to.surface = Surf.None;
    for (const s of [-1, 1]) {
      const rx = x + s * (hw - 0.07);
      to.tube([[rx, 0.92, -a + 0.12], [rx, 0.92, -(a + b1) / 2], [rx, 0.92, -b1 - 0.12]], 0.032, '#7a3428', 0, 8);
      for (let d = a + 0.2; d < b1; d += 0.75) {
        to.box(0.028, 0.9, 0.028, rx, 0.45, -d, '#3a5a50');
        to.box(0.018, 0.018, 0.75, rx, 0.5, -Math.min(d + 0.375, b1 - 0.375), '#3a5a50');
      }
    }
    to.surface = Surf.Generic;
  }
}
