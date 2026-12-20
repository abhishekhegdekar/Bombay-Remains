import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Wind, WIND_PLACE, WIND_GLSL, WIND_GUST_GLSL, gustAt } from '../src/render3d/wind';
import { LAMP_FAIL, lampLevel, wetness } from '../src/render3d/lamps';
import { buildBlock, lampSeed } from '../src/render3d/city';
import { MAPS } from '../src/data/maps';

describe('shared wind', () => {
  it('gusts stay within 1 ± gustiness', () => {
    for (let i = 0; i < 400; i++) {
      const g = gustAt(i * 0.37, 0.8, 0.6, 0.45, i * 3.1 - 200, -i * 7.3);
      expect(g).toBeGreaterThanOrEqual(1 - 0.45 - 1e-9);
      expect(g).toBeLessThanOrEqual(1 + 0.45 + 1e-9);
    }
  });

  it('a gust front travels downwind', () => {
    const w = new Wind();
    w.set(0, 1, 0.5);
    // The same gust seen 9 m further downwind one second later.
    w.time = 3;
    const here = w.gust(10, 0);
    w.time = 4;
    expect(w.gust(19, 0)).toBeCloseTo(here + 0.5 * 0.35 * (Math.sin(4 * 0.23 + 1.3) - Math.sin(3 * 0.23 + 1.3)), 6);
  });

  it('air moves along the wind direction, scaled by strength', () => {
    const w = new Wind();
    w.set(Math.PI / 2, 1.2, 0);
    const v = w.at(0, 0, new THREE.Vector2());
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(2.5 * 1.2, 6);
  });

  it('place and weather set strength; coast and ghat blow harder than the city', () => {
    const w = new Wind();
    w.setPlace('city');
    const city = w.strength;
    w.setPlace('coast');
    expect(w.strength).toBeGreaterThan(city);
    w.setPlace('ghat');
    expect(w.strength).toBeGreaterThan(city);
    w.setPlace('highway', 'rain');
    expect(w.strength).toBeCloseTo(WIND_PLACE.highway.strength + 0.45, 6);
    w.setPlace('highway', 'snow');
    expect(w.strength).toBeLessThan(WIND_PLACE.highway.strength);
    // The shader uniform follows.
    expect(w.uWind.value.z).toBeCloseTo(w.strength, 6);
    expect(w.uWind.value.w).toBeCloseTo(WIND_PLACE.highway.gusty, 6);
  });

  it('the GLSL gust matches the CPU formula', () => {
    // Same constants in both: front spacing and speed are baked into the shader text.
    expect(WIND_GUST_GLSL).toContain('9.0) / 70.0');
    expect(WIND_GUST_GLSL).toContain('0.65 * front + 0.35 * swell');
    expect(WIND_GLSL).toContain(WIND_GUST_GLSL.trim().split('\n')[0]!);
    // The fragment-safe part never touches modelMatrix.
    expect(WIND_GUST_GLSL).not.toContain('modelMatrix');
  });
});

describe('failing street lamps', () => {
  it('steady when nothing fails, and for lamps above the fail share', () => {
    for (let t = 0; t < 10; t += 0.13) {
      expect(lampLevel(0.3, 0, t)).toBe(1);
      expect(lampLevel(0.7, LAMP_FAIL.outbreak, t)).toBe(1);
      // Not a lamp at all.
      expect(lampLevel(0, 1, t)).toBe(1);
    }
  });

  it('dead lamps glow faintly; failing ones mostly burn but drop out', () => {
    expect(lampLevel(0.05, LAMP_FAIL.outbreak, 3)).toBeLessThan(0.1);
    let on = 0;
    let off = 0;
    for (let t = 0; t < 60; t += 0.05) {
      const l = lampLevel(0.4, LAMP_FAIL.outbreak, t);
      if (l > 0.5) on++;
      else off++;
    }
    expect(on).toBeGreaterThan(off * 3);
    expect(off).toBeGreaterThan(0);
  });

  it('lamp seeds are stable and in range', () => {
    for (let s = 0; s < 200; s++) {
      const v = lampSeed(s, s % 2 ? 1 : -1);
      expect(v).toBeGreaterThan(0.01);
      expect(v).toBeLessThan(1);
      expect(lampSeed(s, s % 2 ? 1 : -1)).toBe(v);
    }
  });

  it('a city block tags its lamp heads and pools with the lamp seed, and its wires as wires', () => {
    const mumbai = MAPS.mumbai;
    const g = buildBlock(mumbai.style, 7, 9);
    const glowSway = g.glow.getAttribute('sway').array as Float32Array;
    expect([...glowSway].some((v) => v > 0 && v < 1)).toBe(true);
    const poolSway = g.pools.getAttribute('sway').array as Float32Array;
    expect([...poolSway].some((v) => v > 0 && v < 1)).toBe(true);
    const mainSway = g.main.getAttribute('sway').array as Float32Array;
    expect([...mainSway].some((v) => v === 2)).toBe(true);
  });

  it('each street lamp also lies on the road as a streak, shown as wet as the weather', () => {
    const g = buildBlock(MAPS.mumbai.style, 7, 9);
    const sway = g.pools.getAttribute('sway').array as Float32Array;
    const pos = g.pools.getAttribute('position');
    const streak = [...sway].map((v, i) => [v, i] as const).filter(([v]) => v >= 2);
    expect(streak.length).toBeGreaterThan(0);
    // Flagged 2 + the lamp's own seed, so it fails with its lamp; low on the road, inside the kerbs.
    for (const [v, i] of streak) {
      expect(v - 2).toBeLessThan(1);
      expect(pos.getY(i)).toBeLessThan(0.1);
      expect(Math.abs(pos.getX(i))).toBeLessThan(4.5);
    }
    expect(wetness('rain')).toBe(1);
    expect(wetness('drizzle')).toBeGreaterThan(0);
    expect(wetness('clear')).toBe(0);
  });
});
