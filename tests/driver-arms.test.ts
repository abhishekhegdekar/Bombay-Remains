import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { barHolds, DriverArms, elbowAt, wheelHolds } from '../src/render3d/driverArms';
import { LOOKS } from '../src/render3d/familyLooks';
import { VEHICLES, type VehicleId } from '../src/data/vehicles';
import { Cockpit } from '../src/render3d/cockpit';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

describe('driver arms', () => {
  it('the elbow keeps both bone lengths and points where it is told', () => {
    const s = new THREE.Vector3(0, 0, 0);
    const w = new THREE.Vector3(0, 0, 0.4);
    const e = elbowAt(s, w, 0.3, 0.25, new THREE.Vector3(0, -1, 0));
    expect(e.distanceTo(s)).toBeCloseTo(0.3, 5);
    expect(e.distanceTo(w)).toBeCloseTo(0.25, 5);
    expect(e.y).toBeLessThan(0);
  });

  it('both hands stay on the rim as the wheel turns, each on its own side', () => {
    const wheel = new THREE.Group();
    wheel.position.set(0.35, 1.0, -0.8);
    wheel.rotation.x = -0.6;
    const eye = new THREE.Vector3(0.35, 1.36, -0.33);
    const arms = new DriverArms(LOOKS.raj!, mat, eye, wheel, wheelHolds(0.185));
    for (const turn of [0, 0.75, -0.75]) {
      wheel.rotation.z = turn;
      arms.update();
      for (const miss of arms.misses()) expect(miss).toBeLessThan(0.02);
    }
    arms.dispose();
  });

  it('every ride has hands that reach', () => {
    for (const id of Object.keys(VEHICLES) as VehicleId[]) {
      const c = new Cockpit(id, undefined, { interior: mat, paint: mat, glow: mat, person: mat });
      expect(c.handMisses.length, id).toBe(2);
      for (const miss of c.handMisses) expect(miss, id).toBeLessThan(0.02);
      c.dispose();
    }
    expect(barHolds(0.3, 0, 0).l.at.x).toBeLessThan(0);
  });
});
