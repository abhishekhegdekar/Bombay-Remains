import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { VEHICLES, type VehicleId } from '../src/data/vehicles';
import { buildAuto } from '../src/render3d/models';
import { playerVehicleGeo } from '../src/render3d/props';
import { BLUR_FROM, BLUR_FULL, captureWheels, WheelRig, wheelTravel } from '../src/render3d/wheels';

const IDS = Object.keys(VEHICLES) as VehicleId[];
const build = (id: VehicleId) => captureWheels(() => (id === 'auto' || id === 'eauto' ? buildAuto({ electric: id === 'eauto' }) : playerVehicleGeo(id)));
const rest = { lift: 0, pitch: 0, roll: 0 };

describe('player vehicle wheels', () => {
  it('every vehicle has its wheels built apart, on the ground', () => {
    for (const id of IDS) {
      const { wheels } = build(id);
      const two = id === 'scooter' || id === 'bike' || id === 'sportsbike';
      expect(wheels.length, id).toBe(id === 'auto' || id === 'eauto' ? 3 : two ? 2 : 4);
      // Axle height equals the radius: the tyre touches y = 0.
      for (const w of wheels) expect(Math.abs(w.y - w.r), id).toBeLessThan(0.02);
    }
  });

  it('roll at speed / radius, stop when stopped, and turn back in reverse', () => {
    const { wheels } = build('hatch');
    const r = wheels[0]!.r;
    const rig = new WheelRig(wheels, new THREE.MeshBasicMaterial(), wheelTravel('hatch'));
    for (let i = 0; i < 60; i++) rig.update(1 / 60, 10, 0, rest);
    // One second at 10 m/s: 10 / r radians, forward rolls the top towards -z (negative about x).
    for (const a of rig.spins()) expect(a).toBeCloseTo(-10 / r, 3);
    const before = rig.spins();
    for (let i = 0; i < 30; i++) rig.update(1 / 60, 0, 0, rest);
    expect(rig.spins()).toEqual(before);
    for (let i = 0; i < 60; i++) rig.update(1 / 60, -10, 0, rest);
    for (const a of rig.spins()) expect(a).toBeCloseTo(0, 3);
    // Same distance at 30 fps as at 60.
    const rig30 = new WheelRig(build('hatch').wheels, new THREE.MeshBasicMaterial(), 0.07);
    for (let i = 0; i < 30; i++) rig30.update(1 / 30, 10, 0, rest);
    expect(rig30.spins()[0]).toBeCloseTo(-10 / r, 3);
  });

  it('blur the rims smoothly at speed, and show the spokes again when slow', () => {
    const { wheels } = build('hatch');
    const r = wheels[0]!.r;
    const rig = new WheelRig(wheels, new THREE.MeshBasicMaterial(), wheelTravel('hatch'));
    const discs = (): THREE.Object3D[] => rig.group.children.flatMap((c) => c.children.filter((d) => (d as THREE.Mesh).geometry?.type === 'CircleGeometry'));
    // Each car wheel shows one face, so one disc each.
    expect(discs().length).toBe(4);
    for (let i = 0; i < 60; i++) rig.update(1 / 60, (BLUR_FROM - 2) * r, 0, rest);
    expect(rig.blurAmount).toBe(0);
    expect(discs().every((d) => !d.visible)).toBe(true);
    // It eases in over a few frames, never in one jump.
    rig.update(1 / 60, (BLUR_FULL + 5) * r, 0, rest);
    expect(rig.blurAmount).toBeGreaterThan(0);
    expect(rig.blurAmount).toBeLessThan(0.3);
    for (let i = 0; i < 60; i++) rig.update(1 / 60, (BLUR_FULL + 5) * r, 0, rest);
    expect(rig.blurAmount).toBeGreaterThan(0.9);
    expect(discs().every((d) => d.visible)).toBe(true);
    // The real wheel still turns under the blur.
    expect(Math.abs(rig.spins()[0]!)).toBeGreaterThan(30);
    for (let i = 0; i < 120; i++) rig.update(1 / 60, 0, 0, rest);
    expect(rig.blurAmount).toBeLessThan(0.02);
  });

  it('show both rim faces on bikes and the auto, which are seen from either side', () => {
    const rig = new WheelRig(build('scooter').wheels, new THREE.MeshBasicMaterial(), wheelTravel('scooter'));
    const n = rig.group.children.reduce((k, c) => k + c.children.filter((d) => (d as THREE.Mesh).geometry?.type === 'CircleGeometry').length, 0);
    expect(n).toBe(4);
  });

  it('steer the front wheels into a turn, and only the front ones', () => {
    const rig = new WheelRig(build('suv').wheels, new THREE.MeshBasicMaterial(), wheelTravel('suv'));
    // Body turning right at 0.5 rad/s at 15 m/s: wheels at atan(L·0.5/15), to the right (negative about y).
    let yaw = 0;
    for (let i = 0; i < 60; i++) rig.update(1 / 60, 15, (yaw -= 0.5 / 60), rest);
    expect(rig.steering).toBeCloseTo(-Math.atan((rig.wheelbase * 0.5) / 15), 2);
    const steers = rig.group.children.map((c) => c.rotation.y);
    expect(steers.filter((a) => a !== 0).length).toBe(2);
    // Straight again: the wheels unwind.
    for (let i = 0; i < 60; i++) rig.update(1 / 60, 15, yaw, rest);
    expect(Math.abs(rig.steering)).toBeLessThan(0.01);
    // Stopped: no steering however the body moves.
    for (let i = 0; i < 60; i++) rig.update(1 / 60, 0, (yaw += 0.5 / 60), rest);
    expect(Math.abs(rig.steering)).toBeLessThan(0.01);
  });

  it('stay on the road while the body heaves, within the suspension travel', () => {
    const { wheels } = build('jeep');
    const rig = new WheelRig(wheels, new THREE.MeshBasicMaterial(), 0.1);
    rig.update(1 / 60, 0, 0, { lift: 0.05, pitch: 0, roll: 0 });
    for (const [i, c] of rig.group.children.entries()) expect(c.position.y).toBeCloseTo(wheels[i]!.y - 0.05, 5);
    // A big lift (a wheelie, or up on two wheels) runs out of travel and the wheels leave the road.
    rig.update(1 / 60, 0, 0, { lift: 0.3, pitch: 0, roll: 0 });
    for (const [i, c] of rig.group.children.entries()) expect(c.position.y).toBeCloseTo(wheels[i]!.y - 0.1, 5);
  });
});
