import { describe, expect, it } from 'vitest';
import { playerVehicleGeo } from '../src/render3d/props';
import { GeoBuilder } from '../src/render3d/geo';
import { shapedCar, type CarStyle } from '../src/render3d/cars';

const tris = (g: { getAttribute(n: string): { count: number } }): number => g.getAttribute('position').count / 3;

describe('Vehicles', () => {
  it('keeps every ride within the 3k triangle budget', () => {
    for (const id of ['scooter', 'bike', 'sportsbike', 'hatch', 'suv', 'cab', 'rig']) {
      const n = tris(playerVehicleGeo(id));
      expect(n, id).toBeGreaterThan(500);
      expect(n, id).toBeLessThanOrEqual(3000);
    }
  });

  it('builds every traffic car style within budget', () => {
    for (const style of ['classic', 'sedan', 'hatch', 'suv', 'london'] as CarStyle[]) {
      const b = new GeoBuilder();
      shapedCar(b, 0, 0, { style, len: 4, body: '#c0392b' });
      expect(tris(b.build()), style).toBeLessThanOrEqual(3000);
    }
  });

  it('seats a real rider on the bikes: the model stands taller than the bike alone', () => {
    const g = playerVehicleGeo('scooter');
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeGreaterThan(1.6);
  });
});
