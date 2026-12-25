import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { carShape, driverPlace } from '../src/render3d/cars';
import { Figure } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';
import { seatFamily } from '../src/render3d/seatedFamily';
import { driverSeat, passengerSeat, sitting, takeSeat, type SeatPose } from '../src/render3d/seating';

const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());
function sit(look: keyof typeof LOOKS, p: SeatPose): Figure {
  const f = new Figure({ ...LOOKS[look], rightArm: true }, mat);
  takeSeat(f, p);
  sitting(f, p);
  f.root.updateMatrixWorld(true);
  return f;
}
const LEN = 4.6;

describe('sitting in the SUV', () => {
  const place = driverPlace('suv', LEN);
  const shape = carShape('suv', LEN);

  it('puts Raj behind the wheel with both hands on it', () => {
    const f = sit('raj', driverSeat('suv', LEN));
    const wheel = new THREE.Vector3(place.x, place.wheel.y, -place.wheel.at);
    for (const h of [f.handL, f.handR]) {
      // The wrist is a palm's length from the rim it holds.
      const d = at(h).distanceTo(wheel);
      expect(d).toBeGreaterThan(place.wheel.r - 0.06);
      expect(d).toBeLessThan(place.wheel.r + 0.12);
    }
    expect(at(f.head).y).toBeGreaterThan(shape.belt);
    f.dispose();
  });

  it('keeps everyone under the roof, over the floor and on their own side', () => {
    for (const [who, row, x] of [['tanvi', 0, -0.42], ['lara', 1, 0.5], ['rider', 1, -0.5], ['auntie', 2, -0.38], ['guard', 2, 0.38]] as const) {
      const look = LOOKS[who] as { height?: number };
      const p = passengerSeat('suv', LEN, row, x, look.height ?? 1);
      const f = sit(who, p);
      expect(at(f.head).y, who).toBeLessThan(shape.roof - 0.12);
      for (const foot of [f.footL, f.footR]) expect(at(foot).y, who).toBeGreaterThan(place.floor);
      for (const h of [f.handL, f.handR]) expect(Math.sign(at(h).x), who).toBe(Math.sign(x));
      f.dispose();
    }
  });

  it('hides the luggage behind the last seats and lists the family in order', () => {
    const g = new THREE.Group();
    const s = seatFamily(g, mat);
    expect(s.all.length).toBe(7);
    // Other scenes rely on the driver being first and Sheru last.
    expect(g.children[0]).toBe(s.all[0]);
    expect(g.children[g.children.length - 1]).toBe(s.all[3]);
    const box = new THREE.Box3().setFromObject(s.load);
    expect(box.max.y).toBeLessThan(shape.roof - 0.1);
    expect(box.max.z).toBeLessThan(-shape.gRear);
  });
});
