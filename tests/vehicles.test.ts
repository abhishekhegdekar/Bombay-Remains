import { describe, expect, it } from 'vitest';
import { playerVehicleGeo, withoutRider } from '../src/render3d/props';
import { captureWheels } from '../src/render3d/wheels';
import { GeoBuilder } from '../src/render3d/geo';
import { shapedCar, type CarStyle } from '../src/render3d/cars';

const tris = (g: { getAttribute(n: string): { count: number } }): number => g.getAttribute('position').count / 3;

describe('Vehicles', () => {
  // One player ride is a single draw, so triangles are cheap next to draw calls: the budget leaves
  // room for detailed wheels, plates, armour and trim. Traffic shares one geometry per style.
  // Raj's SUV is the story's hero vehicle, on screen in every drive and cut scene: its bent-tube
  // bull bar, roll bar and roof rack get a little more room.
  // v4: car bodies are smooth lofted shells (about 900 triangles more than the extruded slabs).
  // v4.1: lamps, bumpers, grilles and armour are curved parts of the skin instead of boxes on it.
  // Tyres with a cut tread, rims with real depth, open arches and full two-wheelers cost more again:
  // about 2.5k a wheel, once, for the one ride the player is on.
  it('keeps every ride within the 20k triangle budget (28k for the open jeep and the story SUV)', () => {
    for (const id of ['scooter', 'bike', 'sportsbike', 'hatch', 'suv', 'cab', 'van', 'jeep', 'rig']) {
      const { result, wheels } = captureWheels(() => withoutRider(() => playerVehicleGeo(id)));
      const n = tris(result) + wheels.reduce((sum, w) => sum + tris(w.geo.build()), 0);
      expect(n, id).toBeGreaterThan(500);
      expect(n, id).toBeLessThanOrEqual(id === 'rig' || id === 'jeep' ? 28_000 : 20_000);
    }
  });

  it('builds every traffic car style within budget', () => {
    for (const style of ['classic', 'sedan', 'hatch', 'suv', 'london'] as CarStyle[]) {
      const b = new GeoBuilder();
      shapedCar(b, 0, 0, { style, len: 4, body: '#c0392b' });
      expect(tris(b.build()), style).toBeLessThanOrEqual(6600);
    }
  });

  it('seats a real rider on the bikes: the model stands taller than the bike alone', () => {
    const g = playerVehicleGeo('scooter');
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeGreaterThan(1.6);
  });
});
