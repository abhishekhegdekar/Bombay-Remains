import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bendPoint, clearBend, CURVES, roadCurve, roadHeading, setBend, SIDE } from '../src/render3d/bend';
import { cutAlongRoad } from '../src/render3d/tessellate';

/** A place on the drive (x across, s metres along) as drawn when the ride is at `ride`. */
const drawn = (ride: number, x: number, s: number, y = 0): THREE.Vector3 => bendPoint(new THREE.Vector3(x, y, -s)).add(new THREE.Vector3(0, 0, ride));

describe('the winding road', () => {
  afterEach(clearBend);

  it('is one solid world: distances between places never change as the ride goes along', () => {
    for (const curve of Object.values(CURVES)) {
      const places: Array<[number, number]> = [[0, 400], [-6, 420], [9, 455], [30, 470], [-60, 500]];
      const measure = (ride: number): number[] => {
        setBend(curve!, ride);
        const p = places.map(([x, s]) => drawn(ride, x, s).setY(0));
        return p.flatMap((a, i) => p.slice(i + 1).map((b) => a.distanceTo(b)));
      };
      const from = measure(380);
      for (const ride of [395, 410, 430, 460]) measure(ride).forEach((d, i) => expect(Math.abs(d - from[i]!)).toBeLessThan(0.12));
    }
  });

  it('leaves everything beside the ride where the rules have it', () => {
    setBend(CURVES.ghat!, 1234);
    for (const x of [-4, 0, 3.2]) {
      const p = drawn(1234, x, 1234, 1);
      expect(p.x).toBeCloseTo(x, 4);
      expect(p.y).toBeCloseTo(1, 4);
      expect(p.z).toBeCloseTo(0, 4);
    }
    // Three metres ahead, the length of the ride, it is still where it was to a few centimetres.
    expect(drawn(1234, 0, 1237).distanceTo(new THREE.Vector3(0, 0, -3))).toBeLessThan(0.05);
  });

  it('never bends so hard that the land beside the road would fold over', () => {
    for (const curve of Object.values(CURVES)) {
      for (let s = 0; s < 4000; s += 7) {
        setBend(curve!, s);
        expect(Math.abs(roadCurve()) * SIDE).toBeLessThan(0.8);
        expect(Math.abs(roadHeading())).toBeLessThan(0.5);
      }
    }
  });
});

describe('cutAlongRoad', () => {
  it('cuts long faces into steps and keeps their area and colours', () => {
    const g = new THREE.PlaneGeometry(2, 24).rotateX(-Math.PI / 2).translate(0, 0, -12);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(0.5), 3));
    const cut = cutAlongRoad(g, 6);
    const p = cut.getAttribute('position');
    let area = 0;
    for (let i = 0; i < p.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      expect(Math.max(a.z, b.z, c.z) - Math.min(a.z, b.z, c.z)).toBeLessThan(6.7);
      const cross = b.sub(a).cross(c.sub(a));
      expect(cross.y).toBeGreaterThan(-1e-6);
      area += cross.length() / 2;
    }
    expect(area).toBeCloseTo(48, 3);
    expect(cut.getAttribute('color').getX(p.count - 1)).toBeCloseTo(0.5);
  });

  it('leaves short pieces alone', () => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    expect(cutAlongRoad(g, 6)).toBe(g);
  });
});
