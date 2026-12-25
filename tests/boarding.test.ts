import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { boardPose, doorOpen, ParkedCar, SEATS } from '../src/render3d/boarding';
import { openRide } from '../src/render3d/carDoors';
import { Figure } from '../src/render3d/rig';
import { LOOKS } from '../src/render3d/familyLooks';

const mat = new THREE.MeshBasicMaterial();

describe('getting into the car', () => {
  it('has four doors, a cabin to see through them, and glass in each', () => {
    const r = openRide('#4a5a3a');
    expect(r.doors.map((d) => `${d.side}${d.rear}`).sort()).toEqual(['-1false', '-1true', '1false', '1true']);
    for (const g of [r.shell, r.cabin, r.bonnet, r.bay, ...r.doors.flatMap((d) => [d.body, d.glass])]) {
      expect(g.getAttribute('position').count).toBeGreaterThan(20);
      expect(Array.from(g.getAttribute('position').array).every(Number.isFinite)).toBe(true);
    }
  });

  it('opens the door before anybody is in the doorway and has it shut at the end', () => {
    expect(doorOpen(0)).toBe(0);
    expect(doorOpen(0.3)).toBe(1);
    expect(doorOpen(0.8)).toBe(1);
    expect(doorOpen(1)).toBe(0);
  });

  it('brings each of them from the ground beside the door down onto their own seat, without a jump', () => {
    for (const who of ['raj', 'tanvi', 'lara'] as const) {
      const car = new ParkedCar(new THREE.Group(), mat, '#4a5a3a', 0, new THREE.Color('#222'));
      const seat = SEATS[who];
      const way = car.way(seat);
      const [x, z] = [way.x, -way.y];
      let last: THREE.Vector3 | null = null;
      for (let k = 0; k < 1; k += 1 / 40) {
        const f = new Figure(LOOKS[who], mat, mat);
        expect(boardPose(f, f.root, car, seat, k, x, z, 0)).toBe(true);
        f.root.updateMatrixWorld(true);
        const hips = f.hips.getWorldPosition(new THREE.Vector3());
        if (last) expect(hips.distanceTo(last), `${who} at ${k.toFixed(2)}`).toBeLessThan(0.24);
        last = hips;
      }
      const at = car.seatAt(seat, new THREE.Vector3());
      expect(Math.hypot(last!.x - at.x, last!.z - at.z), who).toBeLessThan(0.15);
    }
  }, 20_000);
});
